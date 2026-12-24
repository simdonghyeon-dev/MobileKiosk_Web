namespace MobileKiosk.Agent;

public sealed class AgentOptions
{
    public const string SectionName = "Agent";

    public string ServerBaseUrl { get; set; } = "http://localhost:5000";
    public string Ykiho { get; set; } = "";
    public string AgentKey { get; set; } = "";
    public int HeartbeatIntervalSeconds { get; set; } = 25;
    public int ReconnectMinSeconds { get; set; } = 3;
    public int ReconnectMaxSeconds { get; set; } = 30;

    public Uri BuildWebSocketUri(string? ykiho)
    {
        if (string.IsNullOrWhiteSpace(ServerBaseUrl))
            throw new InvalidOperationException("Agent:ServerBaseUrl configuration is required.");

        var trimmedYkiho = ykiho?.Trim();
        if (string.IsNullOrWhiteSpace(trimmedYkiho))
            throw new InvalidOperationException("A hospital Ykiho is required.");

        if (!Uri.TryCreate(ServerBaseUrl.Trim().TrimEnd('/'), UriKind.Absolute, out var baseUri))
            throw new InvalidOperationException($"Invalid Agent:ServerBaseUrl '{ServerBaseUrl}'.");

        var wsScheme = baseUri.Scheme.ToLowerInvariant() switch
        {
            "http" => "ws",
            "https" => "wss",
            "ws" => "ws",
            "wss" => "wss",
            _ => throw new InvalidOperationException($"Unsupported scheme '{baseUri.Scheme}' in Agent:ServerBaseUrl.")
        };

        var basePath = baseUri.AbsolutePath.TrimEnd('/');
        var builder = new UriBuilder(baseUri)
        {
            Scheme = wsScheme,
            Path = $"{basePath}/api/hospitals/{Uri.EscapeDataString(trimmedYkiho)}/ws/agent",
            Query = "",
            Fragment = ""
        };

        return builder.Uri;
    }
}
