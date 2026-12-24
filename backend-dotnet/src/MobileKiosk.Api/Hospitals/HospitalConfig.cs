namespace MobileKiosk.Api.Hospitals;

public sealed class HospitalConfig
{
    public string Ykiho { get; init; } = "";
    public string Name { get; init; } = "";
    public string AgentKey { get; init; } = "";
    public string AdminPin { get; init; } = "";
    public bool Enabled { get; init; } = true;
}

public sealed record PublicHospitalInfo(string Ykiho, string Name, bool Enabled);
