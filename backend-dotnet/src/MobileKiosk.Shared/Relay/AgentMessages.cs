namespace MobileKiosk.Shared.Relay;

public static class AgentMessageTypes
{
    public const string Request = "request";
    public const string Response = "response";
    public const string Ping = "ping";
    public const string Pong = "pong";
}

public sealed class AgentMessage
{
    public string Type { get; init; } = AgentMessageTypes.Request;
    public AgentRequest? Request { get; init; }
    public AgentResponse? Response { get; init; }
    public DateTimeOffset Timestamp { get; init; } = DateTimeOffset.UtcNow;
}

public sealed class AgentRequest
{
    public string RequestId { get; init; } = Guid.NewGuid().ToString("N");
    public required string Action { get; init; }
    public required string Ykiho { get; init; }
    public string? PayloadJson { get; init; }
    public DateTimeOffset CreatedAt { get; init; } = DateTimeOffset.UtcNow;
}

public sealed class AgentResponse
{
    public required string RequestId { get; init; }
    public bool Success { get; init; }
    public int StatusCode { get; init; }
    public string? PayloadJson { get; init; }
    public string? ErrorMessage { get; init; }
}
