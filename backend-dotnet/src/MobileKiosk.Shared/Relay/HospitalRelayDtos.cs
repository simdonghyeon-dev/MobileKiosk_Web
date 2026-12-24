namespace MobileKiosk.Shared.Relay;

public static class AgentActions
{
    public const string SearchPatients = "patient.search";
    public const string CreateReceipt = "receipt.create";
    public const string CreateQuestionnaireReceipt = "receipt.create.questionnaire";
    public const string GetWaitingStatus = "waiting.status";
}

public sealed class HospitalPatientSearchRequest
{
    public string? QrToken { get; init; }
    public string Phone { get; init; } = "";
}

public sealed class HospitalPatientItem
{
    public string ChartNo { get; init; } = "";
    public string PatientName { get; init; } = "";
    public string BirthDate { get; init; } = "";
}

public sealed class HospitalReceiptRequest
{
    public string? QrToken { get; init; }
    public string? ChartNo { get; init; }
    public string? Name { get; init; }
    public string? Phone { get; init; }
    public string? BirthDate { get; init; }
    public string? Symptom { get; init; }
    public string? DepartmentCode { get; init; }
    public string? ReservationNo { get; init; }
    public string? QuestionnaireRevision { get; init; }
    public string[]? SelectedQuestionIds { get; init; }
    public string? QuestionnaireMemo { get; init; }
}

public sealed class HospitalReceiptResult
{
    public bool Success { get; init; }
    public string Message { get; init; } = "";
    public string? ReceiptNo { get; init; }
    public string? WaitingNum { get; init; }
    public string? ReceiptTime { get; init; }
}

public sealed class WaitingStatusRequest
{
    public string Phone { get; init; } = "";
}

public sealed class WaitingStatusItem
{
    public string PatientName { get; init; } = "";
    public int WaitNo { get; init; }
    public int WaitingOrder { get; init; }
    public string DepartmentName { get; init; } = "";
    public string? DoctorName { get; init; }
    public string? ReceiptTime { get; init; }
    public string Status { get; init; } = "";
    public bool IsCalled { get; init; }
    public string? CallMessage { get; init; }
}
