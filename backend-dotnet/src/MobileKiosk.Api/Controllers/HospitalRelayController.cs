using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MobileKiosk.Api.Hospitals;
using MobileKiosk.Api.Relay;
using MobileKiosk.Api.Sessions;
using MobileKiosk.Shared.Relay;

namespace MobileKiosk.Api.Controllers;

[ApiController]
[Route("api/hospitals/{ykiho}")]
public sealed partial class HospitalRelayController(
    HospitalRegistryService registry,
    HospitalSettingsService settingsService,
    ReceiptInFlightGuard inFlightGuard,
    AgentHubService hub,
    ILogger<HospitalRelayController> logger) : ControllerBase
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [HttpPost("patients/search")]
    [EnableRateLimiting("patient-search")]
    public async Task<IActionResult> SearchPatients(
        string ykiho,
        [FromBody] HospitalPatientSearchRequest? request,
        CancellationToken cancellationToken)
    {
        if (request is null)
            return BadRequest(new { success = false, message = "요청 본문이 비어 있습니다." });

        var hospital = registry.FindPublic(ykiho);
        if (hospital is null)
            return NotFound(new { success = false, message = "등록되지 않은 요양기관번호입니다." });
        if (!hospital.Enabled)
            return BadRequest(new { success = false, message = "비활성화된 병원입니다." });
        if (!string.IsNullOrWhiteSpace(request.QrToken))
            return BadRequest(new { success = false, code = "QR_SESSION_UNSUPPORTED", message = "동적 QR 세션은 더 이상 지원하지 않습니다. 병원의 고정 QR 코드로 다시 접속해 주세요." });

        var settings = settingsService.GetSettings(hospital);
        if (!settings.IsOpenNow)
        {
            return BadRequest(new
            {
                success = false,
                code = "RECEIPT_CLOSED",
                message = settings.ClosedReason ?? "현재 모바일 접수가 마감되었습니다."
            });
        }

        var normalizedPhone = NormalizePhone(request.Phone);
        if (!MobilePhoneRegex().IsMatch(normalizedPhone))
            return BadRequest(new { success = false, message = "올바른 휴대폰번호 형식이 아닙니다." });

        var agentRequest = new AgentRequest
        {
            Action = AgentActions.SearchPatients,
            Ykiho = hospital.Ykiho,
            PayloadJson = JsonSerializer.Serialize(new HospitalPatientSearchRequest
            {
                QrToken = "STATIC-URL",
                Phone = normalizedPhone
            }, JsonOptions)
        };

        var agentResponse = await hub.SendAsync(hospital.Ykiho, agentRequest, cancellationToken);
        if (!agentResponse.Success)
            return RelayFailure(agentRequest, agentResponse, "환자 정보 조회 중 오류가 발생했습니다.");

        if (!TryParsePayloadList<HospitalPatientItem>(agentResponse.PayloadJson, out var rawItems))
        {
            LogRelayFailure(hospital.Ykiho, agentRequest.Action, agentRequest.RequestId, StatusCodes.Status502BadGateway);
            return StatusCode(StatusCodes.Status502BadGateway, new
            {
                success = false,
                message = "병원 에이전트 환자 조회 응답 형식이 올바르지 않습니다."
            });
        }

        var items = rawItems
            .Select(item => new HospitalPatientItem
            {
                ChartNo = item.ChartNo,
                PatientName = SharedNameMasker.Mask(item.PatientName),
                BirthDate = MaskBirthDate(item.BirthDate)
            })
            .ToArray();

        return Ok(new { success = true, data = items });
    }

    [HttpPost("receipt")]
    [EnableRateLimiting("receipt-create")]
    public async Task<IActionResult> CreateReceipt(
        string ykiho,
        [FromBody] HospitalReceiptRequest? request,
        CancellationToken cancellationToken)
    {
        if (request is null)
            return BadRequest(new { success = false, message = "요청 본문이 비어 있습니다." });

        var hospital = registry.FindPublic(ykiho);
        if (hospital is null)
            return NotFound(new { success = false, message = "등록되지 않은 요양기관번호입니다." });
        if (!hospital.Enabled)
            return BadRequest(new { success = false, message = "비활성화된 병원입니다." });
        if (!string.IsNullOrWhiteSpace(request.QrToken))
            return BadRequest(new { success = false, code = "QR_SESSION_UNSUPPORTED", message = "동적 QR 세션은 더 이상 지원하지 않습니다. 병원의 고정 QR 코드로 다시 접속해 주세요." });

        var settings = settingsService.GetSettings(hospital);
        if (!settings.IsOpenNow)
        {
            return BadRequest(new
            {
                success = false,
                code = "RECEIPT_CLOSED",
                message = settings.ClosedReason ?? "현재 모바일 접수가 마감되었습니다."
            });
        }

        string? questionnaireMemo = null;
        if (settings.Questionnaire.Enabled == true)
        {
            if (request.SelectedQuestionIds is null ||
                !string.Equals(request.QuestionnaireRevision, settings.QuestionnaireRevision, StringComparison.Ordinal))
            {
                return Conflict(new
                {
                    success = false,
                    code = "QUESTIONNAIRE_CHANGED",
                    message = "사전문진이 변경되었거나 누락되었습니다. 이전 화면으로 돌아가 다시 확인해 주세요."
                });
            }

            var selected = new HashSet<string>(StringComparer.Ordinal);
            foreach (var id in request.SelectedQuestionIds)
            {
                if (string.IsNullOrWhiteSpace(id) || !selected.Add(id))
                    return BadRequest(new { success = false, message = "사전문진 선택 항목이 올바르지 않습니다." });
            }

            var questions = settings.Questionnaire.Questions!;
            if (selected.Any(id => !questions.Any(question => question?.Id == id)))
                return BadRequest(new { success = false, message = "사전문진 선택 항목이 올바르지 않습니다." });

            questionnaireMemo = string.Join(", ", questions
                .Where(question => question is not null && selected.Contains(question.Id!))
                .Select(question => question!.Title!.Trim()));
        }
        else if (request.SelectedQuestionIds is not null || request.QuestionnaireRevision is not null)
        {
            return Conflict(new
            {
                success = false,
                code = "QUESTIONNAIRE_CHANGED",
                message = "사전문진이 변경되었습니다. 이전 화면으로 돌아가 다시 확인해 주세요."
            });
        }

        var trimmedChartNo = request.ChartNo?.Trim() ?? "";
        var normalizedPhone = NormalizePhone(request.Phone);
        var trimmedSymptom = request.Symptom?.Trim();

        if (string.IsNullOrEmpty(trimmedChartNo) && string.IsNullOrEmpty(normalizedPhone))
            return BadRequest(new { success = false, message = "차트번호 또는 휴대폰번호가 필요합니다." });

        if (trimmedChartNo.Length > 13)
            return BadRequest(new { success = false, message = "차트번호는 13자 이내로 입력해 주세요." });

        if (!string.IsNullOrEmpty(normalizedPhone) && !MobilePhoneRegex().IsMatch(normalizedPhone))
            return BadRequest(new { success = false, message = "올바른 휴대폰번호 형식이 아닙니다." });

        if (trimmedSymptom is { Length: > 200 })
            return BadRequest(new { success = false, message = "증상/메모는 200자 이내로 입력해 주세요." });

        var inFlightKey = !string.IsNullOrEmpty(trimmedChartNo)
            ? $"{hospital.Ykiho.ToUpperInvariant()}:CHART:{trimmedChartNo}"
            : $"{hospital.Ykiho.ToUpperInvariant()}:PHONE:{normalizedPhone}";

        using var inFlightLease = inFlightGuard.TryAcquire(inFlightKey);
        if (inFlightLease is null)
        {
            return Conflict(new
            {
                success = false,
                code = "ALREADY_PROCESSING",
                message = "이미 접수 처리가 진행 중입니다."
            });
        }

        var normalizedRequest = new HospitalReceiptRequest
        {
            QrToken = "STATIC-URL",
            ChartNo = string.IsNullOrEmpty(trimmedChartNo) ? null : trimmedChartNo,
            Name = string.IsNullOrWhiteSpace(request.Name) ? null : request.Name.Trim(),
            Phone = string.IsNullOrEmpty(normalizedPhone) ? null : normalizedPhone,
            BirthDate = string.IsNullOrWhiteSpace(request.BirthDate) ? null : request.BirthDate.Trim(),
            Symptom = trimmedSymptom,
            DepartmentCode = string.IsNullOrWhiteSpace(request.DepartmentCode) ? null : request.DepartmentCode.Trim(),
            ReservationNo = string.IsNullOrWhiteSpace(request.ReservationNo) ? null : request.ReservationNo.Trim(),
            QuestionnaireMemo = questionnaireMemo
        };

        var agentRequest = new AgentRequest
        {
            Action = questionnaireMemo is null ? AgentActions.CreateReceipt : AgentActions.CreateQuestionnaireReceipt,
            Ykiho = hospital.Ykiho,
            PayloadJson = JsonSerializer.Serialize(normalizedRequest, JsonOptions)
        };

        var agentResponse = await hub.SendAsync(hospital.Ykiho, agentRequest, cancellationToken);
        if (!agentResponse.Success)
            return RelayFailure(agentRequest, agentResponse, "접수 처리 중 오류가 발생했습니다.");

        if (string.IsNullOrWhiteSpace(agentResponse.PayloadJson))
        {
            LogRelayFailure(hospital.Ykiho, agentRequest.Action, agentRequest.RequestId, StatusCodes.Status502BadGateway);
            return StatusCode(StatusCodes.Status502BadGateway, new
            {
                success = false,
                message = "병원 에이전트 접수 응답이 비어 있습니다."
            });
        }

        HospitalReceiptResult? result;
        try
        {
            result = JsonSerializer.Deserialize<HospitalReceiptResult>(agentResponse.PayloadJson, JsonOptions);
        }
        catch (JsonException)
        {
            result = null;
        }

        if (result is null)
        {
            LogRelayFailure(hospital.Ykiho, agentRequest.Action, agentRequest.RequestId, StatusCodes.Status502BadGateway);
            return StatusCode(StatusCodes.Status502BadGateway, new
            {
                success = false,
                message = "병원 에이전트 접수 응답 형식이 올바르지 않습니다."
            });
        }

        if (!result.Success)
        {
            return BadRequest(new
            {
                success = false,
                message = string.IsNullOrWhiteSpace(result.Message) ? "접수 처리에 실패했습니다." : result.Message,
                data = result
            });
        }

        return Ok(new
        {
            success = true,
            data = result
        });
    }

    [HttpPost("waiting/status")]
    [EnableRateLimiting("waiting-status")]
    public async Task<IActionResult> GetWaitingStatus(
        string ykiho,
        [FromBody] WaitingStatusRequest? request,
        CancellationToken cancellationToken)
    {
        if (request is null)
            return BadRequest(new { success = false, message = "요청 본문이 비어 있습니다." });

        var hospital = registry.FindPublic(ykiho);
        if (hospital is null)
            return NotFound(new { success = false, message = "등록되지 않은 요양기관번호입니다." });
        if (!hospital.Enabled)
            return BadRequest(new { success = false, message = "비활성화된 병원입니다." });

        var normalizedPhone = NormalizePhone(request.Phone);
        if (!MobilePhoneRegex().IsMatch(normalizedPhone))
            return BadRequest(new { success = false, message = "올바른 휴대폰번호 형식이 아닙니다." });

        var agentRequest = new AgentRequest
        {
            Action = AgentActions.GetWaitingStatus,
            Ykiho = hospital.Ykiho,
            PayloadJson = JsonSerializer.Serialize(new { phone = normalizedPhone }, JsonOptions)
        };

        var agentResponse = await hub.SendAsync(hospital.Ykiho, agentRequest, cancellationToken);
        if (!agentResponse.Success)
            return RelayFailure(agentRequest, agentResponse, "대기 순번 조회 중 오류가 발생했습니다.");

        if (!TryParsePayloadList<WaitingStatusItem>(agentResponse.PayloadJson, out var rawItems))
        {
            LogRelayFailure(hospital.Ykiho, agentRequest.Action, agentRequest.RequestId, StatusCodes.Status502BadGateway);
            return StatusCode(StatusCodes.Status502BadGateway, new
            {
                success = false,
                message = "병원 에이전트 대기 순번 응답 형식이 올바르지 않습니다."
            });
        }

        var items = rawItems
            .Select(item => new WaitingStatusItem
            {
                PatientName = SharedNameMasker.Mask(item.PatientName),
                WaitNo = item.WaitNo,
                WaitingOrder = item.WaitingOrder,
                DepartmentName = item.DepartmentName,
                DoctorName = item.DoctorName,
                ReceiptTime = item.ReceiptTime,
                Status = item.Status,
                IsCalled = item.IsCalled,
                CallMessage = item.CallMessage
            })
            .ToArray();

        return Ok(new { success = true, data = items });
    }

    private IActionResult RelayFailure(AgentRequest request, AgentResponse response, string defaultMessage)
    {
        var statusCode = response.StatusCode >= 400
            ? response.StatusCode
            : StatusCodes.Status502BadGateway;
        if (response.StatusCode < 400)
            LogRelayFailure(request.Ykiho, request.Action, request.RequestId, statusCode);

        return StatusCode(statusCode, new
        {
            success = false,
            message = response.ErrorMessage ?? defaultMessage
        });
    }

    private void LogRelayFailure(string ykiho, string action, string requestId, int statusCode)
    {
        if (statusCode is StatusCodes.Status502BadGateway
            or StatusCodes.Status503ServiceUnavailable
            or StatusCodes.Status504GatewayTimeout)
        {
            logger.LogWarning(
                "Hospital relay failed. Ykiho={Ykiho}, Action={Action}, RequestId={RequestId}, StatusCode={StatusCode}",
                ykiho,
                action,
                requestId,
                statusCode);
        }
    }

    private static bool TryParsePayloadList<T>(string? payloadJson, out List<T> items)
    {
        items = [];
        if (string.IsNullOrWhiteSpace(payloadJson))
            return false;

        try
        {
            var parsed = JsonSerializer.Deserialize<List<T>>(payloadJson, JsonOptions);
            if (parsed is null)
                return false;

            items = parsed;
            return true;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    private static string MaskBirthDate(string? birthDate)
    {
        if (string.IsNullOrWhiteSpace(birthDate))
            return "";

        var digits = new string(birthDate.Where(char.IsDigit).ToArray());
        if (digits.Length == 8)
            return $"{digits[..4]}-{digits[4..6]}-**";
        if (digits.Length == 6)
            return $"{digits[..2]}-{digits[2..4]}-**";

        return digits.Length >= 4 ? $"{digits[..4]}-**-**" : "**";
    }

    private static string NormalizePhone(string? phone) =>
        string.IsNullOrWhiteSpace(phone)
            ? ""
            : new string(phone.Where(char.IsDigit).ToArray());

    [GeneratedRegex(@"^01[016789]\d{7,8}$")]
    private static partial Regex MobilePhoneRegex();
}
