namespace MobileKiosk.Api.Hospitals;

public sealed class AgentRegistration
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string AgentKey { get; set; } = "";
    public string AdminPin { get; set; } = "";
    public bool Enabled { get; set; } = true;
}

public sealed record PendingAgentEnrollment(string RegistrationId, string Name, string Ykiho);

internal enum AgentAuthenticationResult
{
    Authorized,
    PendingApproval,
    Unauthorized
}
