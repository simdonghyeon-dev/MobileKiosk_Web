using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using MobileKiosk.Agent.Iplus;
using MobileKiosk.Shared.Relay;

namespace MobileKiosk.Agent.Handlers;

using static AgentActionHandlerSupport;

public sealed class IplusAgentActionHandler(
    IIplusReceiptRepository receiptRepository,
    IWaitingStatusRepository waitingRepository,
    IMemoryCache cache,
    IOptions<IplusOptions> options,
    TimeProvider clock,
    ILogger<IplusAgentActionHandler> logger) : IAgentActionHandler
{
    public Task<AgentResponse> HandleAsync(AgentRequest request, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        return request.Action switch
        {
            AgentActions.SearchPatients => HandleSearchPatientsAsync(request, cancellationToken),
            AgentActions.CreateReceipt or AgentActions.CreateQuestionnaireReceipt => HandleCreateReceiptAsync(request, cancellationToken),
            AgentActions.GetWaitingStatus => HandleGetWaitingStatusAsync(request, cancellationToken),
            _ => Task.FromResult(new AgentResponse
            {
                RequestId = request.RequestId,
                Success = false,
                StatusCode = 404,
                ErrorMessage = $"지원하지 않는 작업입니다: {request.Action}"
            })
        };
    }

    private async Task<AgentResponse> HandleSearchPatientsAsync(
        AgentRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryDeserializePayload<HospitalPatientSearchRequest>(request, out var payload))
            return BadRequest(request.RequestId, "환자 조회 요청 데이터 형식이 올바르지 않습니다.");

        if (payload is null)
            return BadRequest(request.RequestId, "환자 조회 요청 데이터가 누락되었습니다.");

        var normalizedPhone = NormalizePhone(payload.Phone);
        if (!IsValidPhoneDigits(normalizedPhone))
            return BadRequest(request.RequestId, "환자 조회 요청 필수 값(Phone)이 누락되었거나 형식이 올바르지 않습니다.");

        try
        {
            var patients = await receiptRepository.FindPatientsByPhoneAsync(normalizedPhone, cancellationToken);
            var items = patients
                .Select(p => new HospitalPatientItem
                {
                    ChartNo = p.ChartNo,
                    PatientName = p.Name,
                    BirthDate = p.BirthDate
                })
                .ToArray();

            logger.LogInformation(
                "iplus patient.search processed for Ykiho={Ykiho}, RequestId={RequestId}, Count={Count}",
                request.Ykiho,
                request.RequestId,
                items.Length);

            return new AgentResponse
            {
                RequestId = request.RequestId,
                Success = true,
                StatusCode = 200,
                PayloadJson = Serialize(items)
            };
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            logger.LogError(
                ex,
                "iplus DB error during patient.search for Ykiho={Ykiho}, RequestId={RequestId} ({ExceptionType})",
                request.Ykiho,
                request.RequestId,
                ex.GetType().Name);

            return new AgentResponse
            {
                RequestId = request.RequestId,
                Success = false,
                StatusCode = 502,
                ErrorMessage = "병원 DB 조회 중 오류가 발생했습니다."
            };
        }
    }

    private async Task<AgentResponse> HandleCreateReceiptAsync(
        AgentRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryDeserializePayload<HospitalReceiptRequest>(request, out var payload))
            return BadRequest(request.RequestId, "접수 요청 데이터 형식이 올바르지 않습니다.");

        if (payload is null)
            return BadRequest(request.RequestId, "접수 요청 데이터가 누락되었습니다.");

        var hasQuestionnaire = request.Action == AgentActions.CreateQuestionnaireReceipt;
        if (hasQuestionnaire && payload.QuestionnaireMemo is null)
            return BadRequest(request.RequestId, "사전문진 데이터가 누락되었습니다.");

        var chartNo = payload.ChartNo?.Trim() ?? "";
        var normalizedPhone = NormalizePhone(payload.Phone);

        if (string.IsNullOrEmpty(chartNo) && string.IsNullOrEmpty(normalizedPhone))
            return BadRequest(request.RequestId, "차트번호 또는 휴대폰번호가 필요합니다.");

        if (string.IsNullOrEmpty(chartNo) && !IsValidPhoneDigits(normalizedPhone))
            return BadRequest(request.RequestId, "올바른 휴대폰번호 형식이 아닙니다.");

        if (chartNo.Length > 13)
            return ReceiptFailureResponse(request.RequestId, "유효한 차트번호가 필요합니다.");

        var symptom = payload.Symptom?.Trim() ?? "";
        if (symptom.Length > 200)
            return ReceiptFailureResponse(request.RequestId, "증상/메모는 200자 이내로 입력해 주세요.");

        var deptName = payload.DepartmentCode?.Trim() ?? "";
        if (deptName.Length > 25)
            deptName = deptName[..25];

        try
        {
            var patients = !string.IsNullOrEmpty(chartNo)
                ? await receiptRepository.FindPatientsByChartNoAsync(chartNo, cancellationToken)
                : await receiptRepository.FindPatientsByPhoneAsync(normalizedPhone, cancellationToken);

            if (patients.Count == 0)
            {
                return ReceiptFailureResponse(
                    request.RequestId,
                    "등록된 환자 정보를 찾을 수 없습니다. 신환은 원무 데스크에서 접수해 주세요.");
            }

            if (patients.Count >= 2)
            {
                return ReceiptFailureResponse(
                    request.RequestId,
                    "동일 번호로 등록된 환자가 여러 명입니다. 환자를 선택해 다시 시도하거나 원무 데스크에 문의해 주세요.");
            }

            var patient = patients[0];
            var patientName = patient.Name?.Trim() ?? "";
            if (string.IsNullOrEmpty(patientName) || patientName.Length > 25)
            {
                return ReceiptFailureResponse(
                    request.RequestId,
                    "환자 성명 정보가 유효하지 않습니다. 원무 데스크에 문의해 주세요.");
            }

            var moblNo = IsValidPhoneDigits(normalizedPhone)
                ? normalizedPhone
                : NormalizePhone(patient.Phone);

            if (moblNo.Length > 15)
            {
                return ReceiptFailureResponse(
                    request.RequestId,
                    "휴대폰번호 길이가 허용 범위를 초과합니다. 원무 데스크에 문의해 주세요.");
            }

            var now = KoreaTime.Now(clock);
            var regDate = now.ToString("yyyy-MM-dd");
            var regTime = now.ToString("HH:mm");

            var insertResult = await receiptRepository.CreateMobileReceiptAsync(
                new MobileReceiptInsertCommand(
                    RegDate: regDate,
                    RegTime: regTime,
                    ChartNo: patient.ChartNo,
                    PatientName: patientName,
                    MobileNo: moblNo,
                    DepartmentName: deptName,
                    Symptom: symptom,
                    QuestionnaireMemo: hasQuestionnaire ? payload.QuestionnaireMemo : null),
                cancellationToken);

            HospitalReceiptResult result;
            if (insertResult.AlreadyExists)
            {
                result = new HospitalReceiptResult
                {
                    Success = false,
                    Message = insertResult.ExistingStatus == 4
                        ? "오늘 이미 진료가 완료된 접수 내역이 있습니다. 추가 접수는 병원에 방문해 원무 데스크에 문의해 주세요."
                        : "오늘 이미 접수된 환자입니다. 내 진행상태 확인에서 순번을 확인해 주세요."
                };
            }
            else
            {
                if (!string.IsNullOrEmpty(moblNo))
                    cache.Remove(BuildWaitingCacheKey(request.Ykiho, moblNo));
                if (!string.IsNullOrEmpty(normalizedPhone) && normalizedPhone != moblNo)
                    cache.Remove(BuildWaitingCacheKey(request.Ykiho, normalizedPhone));

                var maskedName = SharedNameMasker.Mask(patientName);
                result = new HospitalReceiptResult
                {
                    Success = true,
                    Message = $"{maskedName} 님의 예약접수가 완료되었습니다.",
                    ReceiptNo = insertResult.ReceiptId.ToString(),
                    WaitingNum = insertResult.WaitNo.ToString(),
                    ReceiptTime = now.ToString("yyyy-MM-dd HH:mm:ss")
                };
            }

            logger.LogInformation(
                "iplus receipt.create processed for Ykiho={Ykiho}, RequestId={RequestId}, AlreadyExists={AlreadyExists}, WaitNo={WaitNo}",
                request.Ykiho,
                request.RequestId,
                insertResult.AlreadyExists,
                insertResult.WaitNo);

            return new AgentResponse
            {
                RequestId = request.RequestId,
                Success = true,
                StatusCode = 200,
                PayloadJson = Serialize(result)
            };
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            logger.LogError(
                ex,
                "iplus DB error during receipt.create for Ykiho={Ykiho}, RequestId={RequestId} ({ExceptionType})",
                request.Ykiho,
                request.RequestId,
                ex.GetType().Name);

            return new AgentResponse
            {
                RequestId = request.RequestId,
                Success = false,
                StatusCode = 502,
                ErrorMessage = "병원 DB 처리 중 오류가 발생했습니다."
            };
        }
    }

    private async Task<AgentResponse> HandleGetWaitingStatusAsync(
        AgentRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryDeserializePayload<WaitingStatusRequest>(request, out var payload))
            return BadRequest(request.RequestId, "대기 조회 요청 데이터 형식이 올바르지 않습니다.");

        var normalizedPhone = NormalizePhone(payload?.Phone);
        if (!IsValidPhoneDigits(normalizedPhone))
            return BadRequest(request.RequestId, "대기 조회 요청 필수 값(Phone)이 누락되었거나 형식이 올바르지 않습니다.");

        try
        {
            var cacheSeconds = Math.Max(0, options.Value.WaitingCacheSeconds);
            var cacheKey = BuildWaitingCacheKey(request.Ykiho, normalizedPhone);

            IReadOnlyList<WaitingStatusItem> items;
            if (cacheSeconds > 0 && cache.TryGetValue(cacheKey, out IReadOnlyList<WaitingStatusItem>? cached) && cached is not null)
            {
                items = cached;
            }
            else
            {
                items = await waitingRepository.GetWaitingStatusAsync(request.Ykiho, normalizedPhone, cancellationToken);
                if (cacheSeconds > 0)
                {
                    cache.Set(cacheKey, items, TimeSpan.FromSeconds(cacheSeconds));
                }
            }

            return new AgentResponse
            {
                RequestId = request.RequestId,
                Success = true,
                StatusCode = 200,
                PayloadJson = Serialize(items)
            };
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            logger.LogError(
                ex,
                "iplus DB error during waiting.status for Ykiho={Ykiho}, RequestId={RequestId} ({ExceptionType})",
                request.Ykiho,
                request.RequestId,
                ex.GetType().Name);

            return new AgentResponse
            {
                RequestId = request.RequestId,
                Success = false,
                StatusCode = 502,
                ErrorMessage = "병원 DB 조회 중 오류가 발생했습니다."
            };
        }
    }

    private static string BuildWaitingCacheKey(string? ykiho, string normalizedPhone) =>
        $"waiting:{(ykiho?.Trim().ToUpperInvariant() ?? "")}:{normalizedPhone}";
}
