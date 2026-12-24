using System.Collections.Concurrent;
using MobileKiosk.Agent.Iplus;
using MobileKiosk.Shared.Relay;

namespace MobileKiosk.Agent.Handlers;

using static AgentActionHandlerSupport;

public sealed class MockAgentActionHandler(
    TimeProvider clock,
    ILogger<MockAgentActionHandler> logger) : IAgentActionHandler
{
    private const string ImmediateCallPhone = "01099999999";
    private const string ProgressiveCallPhone = "01088888888";
    private const string ProgressiveCallChartNo = "000888";
    private const string FamilySharedPhone = "01022222222";
    private const string UnregisteredPhone = "01000000000";

    private readonly ConcurrentDictionary<string, int> progressiveWaitingCounts = new(StringComparer.OrdinalIgnoreCase);

    public Task<AgentResponse> HandleAsync(AgentRequest request, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        var response = request.Action switch
        {
            AgentActions.SearchPatients => HandleSearchPatients(request),
            AgentActions.CreateReceipt or AgentActions.CreateQuestionnaireReceipt => HandleCreateReceipt(request),
            AgentActions.GetWaitingStatus => HandleGetWaitingStatus(request),
            _ => new AgentResponse
            {
                RequestId = request.RequestId,
                Success = false,
                StatusCode = 404,
                ErrorMessage = $"지원하지 않는 작업입니다: {request.Action}"
            }
        };

        return Task.FromResult(response);
    }

    private AgentResponse HandleSearchPatients(AgentRequest request)
    {
        if (!TryDeserializePayload<HospitalPatientSearchRequest>(request, out var payload))
            return BadRequest(request.RequestId, "환자 조회 요청 데이터 형식이 올바르지 않습니다.");

        if (payload is null)
            return BadRequest(request.RequestId, "환자 조회 요청 데이터가 누락되었습니다.");

        var normalizedPhone = NormalizePhone(payload.Phone);

        if (!IsValidPhoneDigits(normalizedPhone))
            return BadRequest(request.RequestId, "환자 조회 요청 필수 값(Phone)이 누락되었거나 형식이 올바르지 않습니다.");

        var items = normalizedPhone switch
        {
            ImmediateCallPhone =>
            [
                new HospitalPatientItem
                {
                    ChartNo = "000999",
                    PatientName = "김호출",
                    BirthDate = "19850505"
                }
            ],
            ProgressiveCallPhone =>
            [
                new HospitalPatientItem
                {
                    ChartNo = ProgressiveCallChartNo,
                    PatientName = "박순번",
                    BirthDate = "19781020"
                }
            ],
            FamilySharedPhone =>
            [
                new HospitalPatientItem
                {
                    ChartNo = "000201",
                    PatientName = "이엄마",
                    BirthDate = "19820315"
                },
                new HospitalPatientItem
                {
                    ChartNo = "000202",
                    PatientName = "이아이",
                    BirthDate = "20160722"
                }
            ],
            UnregisteredPhone => Array.Empty<HospitalPatientItem>(),
            _ =>
            [
                new HospitalPatientItem
                {
                    ChartNo = "000123",
                    PatientName = "홍길동",
                    BirthDate = "19900101"
                }
            ]
        };

        logger.LogInformation(
            "Mock patient.search returned for Ykiho={Ykiho}, RequestId={RequestId}, Count={Count}",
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

    private AgentResponse HandleCreateReceipt(AgentRequest request)
    {
        if (!TryDeserializePayload<HospitalReceiptRequest>(request, out var payload))
            return BadRequest(request.RequestId, "접수 요청 데이터 형식이 올바르지 않습니다.");

        if (payload is null)
            return BadRequest(request.RequestId, "접수 요청 데이터가 누락되었습니다.");

        if (request.Action == AgentActions.CreateQuestionnaireReceipt && payload.QuestionnaireMemo is null)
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

        if (string.IsNullOrEmpty(chartNo))
        {
            if (normalizedPhone == UnregisteredPhone)
            {
                return ReceiptFailureResponse(
                    request.RequestId,
                    "등록된 환자 정보를 찾을 수 없습니다. 신환은 원무 데스크에서 접수해 주세요.");
            }

            if (normalizedPhone == FamilySharedPhone)
            {
                return ReceiptFailureResponse(
                    request.RequestId,
                    "동일 번호로 등록된 환자가 여러 명입니다. 환자를 선택해 다시 시도하거나 원무 데스크에 문의해 주세요.");
            }
        }

        if (normalizedPhone == ProgressiveCallPhone || string.Equals(chartNo, ProgressiveCallChartNo, StringComparison.Ordinal))
        {
            progressiveWaitingCounts[BuildProgressiveKey(request.Ykiho)] = 0;
        }

        var now = KoreaTime.Now(clock);
        var result = new HospitalReceiptResult
        {
            Success = true,
            Message = "접수가 완료되었습니다. (Mock)",
            ReceiptNo = $"R{now:yyyyMMddHHmmss}",
            WaitingNum = "1",
            ReceiptTime = now.ToString("yyyy-MM-dd HH:mm:ss")
        };

        logger.LogInformation(
            "Mock receipt created for Ykiho={Ykiho}, RequestId={RequestId}, ReceiptNo={ReceiptNo}",
            request.Ykiho,
            request.RequestId,
            result.ReceiptNo);

        return new AgentResponse
        {
            RequestId = request.RequestId,
            Success = true,
            StatusCode = 200,
            PayloadJson = Serialize(result)
        };
    }

    private AgentResponse HandleGetWaitingStatus(AgentRequest request)
    {
        if (!TryDeserializePayload<WaitingStatusRequest>(request, out var payload))
            return BadRequest(request.RequestId, "대기 조회 요청 데이터 형식이 올바르지 않습니다.");

        var normalizedPhone = NormalizePhone(payload?.Phone);

        if (!IsValidPhoneDigits(normalizedPhone))
            return BadRequest(request.RequestId, "대기 조회 요청 필수 값(Phone)이 누락되었거나 형식이 올바르지 않습니다.");

        WaitingStatusItem[] items;
        switch (normalizedPhone)
        {
            case ImmediateCallPhone:
                items =
                [
                    new WaitingStatusItem
                    {
                        PatientName = "김호출",
                        WaitNo = 1,
                        WaitingOrder = 0,
                        DepartmentName = "1진료실",
                        Status = "호출됨",
                        IsCalled = true,
                        CallMessage = "1진료실로 입장해 주세요."
                    }
                ];
                break;

            case ProgressiveCallPhone:
                var count = progressiveWaitingCounts.AddOrUpdate(
                    BuildProgressiveKey(request.Ykiho),
                    1,
                    (_, prev) => prev + 1);
                var isCalled = count >= 2;
                items =
                [
                    new WaitingStatusItem
                    {
                        PatientName = "박순번",
                        WaitNo = 2,
                        WaitingOrder = isCalled ? 0 : 1,
                        DepartmentName = "2진료실",
                        Status = isCalled ? "호출됨" : "대기중",
                        IsCalled = isCalled,
                        CallMessage = isCalled ? "2진료실로 입장해 주세요." : null
                    }
                ];
                break;

            case FamilySharedPhone:
                items =
                [
                    new WaitingStatusItem
                    {
                        PatientName = "이엄마",
                        WaitNo = 4,
                        WaitingOrder = 2,
                        DepartmentName = "내과",
                        Status = "대기중",
                        IsCalled = false,
                        CallMessage = null
                    },
                    new WaitingStatusItem
                    {
                        PatientName = "이아이",
                        WaitNo = 5,
                        WaitingOrder = 3,
                        DepartmentName = "소아과",
                        Status = "대기중",
                        IsCalled = false,
                        CallMessage = null
                    }
                ];
                break;

            case UnregisteredPhone:
                items = [];
                break;

            default:
                items =
                [
                    new WaitingStatusItem
                    {
                        PatientName = "홍길동",
                        WaitNo = 3,
                        WaitingOrder = 3,
                        DepartmentName = "내과",
                        Status = "대기중",
                        IsCalled = false,
                        CallMessage = null
                    }
                ];
                break;
        }

        logger.LogInformation(
            "Mock waiting status returned for Ykiho={Ykiho}, RequestId={RequestId}, Count={Count}",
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

    private static string BuildProgressiveKey(string? ykiho) =>
        $"{ykiho?.Trim().ToUpperInvariant() ?? ""}:{ProgressiveCallPhone}";


}
