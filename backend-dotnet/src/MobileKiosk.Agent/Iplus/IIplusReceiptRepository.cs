namespace MobileKiosk.Agent.Iplus;

public sealed record IplusPatient(string ChartNo, string Name, string BirthDate = "", string Phone = "");

public sealed record MobileReceiptInsertCommand(
    string RegDate,
    string RegTime,
    string ChartNo,
    string PatientName,
    string MobileNo,
    string DepartmentName,
    string Symptom,
    string? QuestionnaireMemo);

public sealed record MobileReceiptInsertResult(
    bool AlreadyExists,
    long ReceiptId,
    int WaitNo,
    int? ExistingStatus = null);

public interface IIplusReceiptRepository
{
    Task<IReadOnlyList<IplusPatient>> FindPatientsByChartNoAsync(
        string chartNo,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<IplusPatient>> FindPatientsByPhoneAsync(
        string normalizedPhone,
        CancellationToken cancellationToken);

    Task<MobileReceiptInsertResult> CreateMobileReceiptAsync(
        MobileReceiptInsertCommand command,
        CancellationToken cancellationToken);
}
