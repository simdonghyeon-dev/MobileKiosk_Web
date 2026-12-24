namespace MobileKiosk.Api.Relay;

public sealed class RelayOptions
{
    public int MaxConnectedAgents { get; init; } = 200;
    public int RequestTimeoutSeconds { get; init; } = 15;
    public int HeartbeatIntervalSeconds { get; init; } = 25;
    public int IdleTimeoutSeconds { get; init; } = 90;
}
