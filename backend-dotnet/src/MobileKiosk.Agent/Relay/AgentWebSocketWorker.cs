using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using MobileKiosk.Agent.Handlers;
using MobileKiosk.Agent.Iplus;
using MobileKiosk.Shared.Relay;

namespace MobileKiosk.Agent.Relay;

public sealed class AgentWebSocketWorker : BackgroundService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly IOptions<AgentOptions> options;
    private readonly IHospitalNumberProvider hospitalNumberProvider;
    private readonly IAgentActionHandler actionHandler;
    private readonly TimeProvider clock;
    private readonly ILogger<AgentWebSocketWorker> logger;
    private readonly Func<Uri, string, CancellationToken, Task<WebSocket>> connector;

    public AgentWebSocketWorker(
        IOptions<AgentOptions> options,
        IHospitalNumberProvider hospitalNumberProvider,
        IAgentActionHandler actionHandler,
        TimeProvider clock,
        ILogger<AgentWebSocketWorker> logger)
        : this(options, hospitalNumberProvider, actionHandler, clock, logger, DefaultConnectAsync)
    {
    }

    internal AgentWebSocketWorker(
        IOptions<AgentOptions> options,
        IHospitalNumberProvider hospitalNumberProvider,
        IAgentActionHandler actionHandler,
        TimeProvider clock,
        ILogger<AgentWebSocketWorker> logger,
        Func<Uri, string, CancellationToken, Task<WebSocket>> connector)
    {
        this.options = options;
        this.hospitalNumberProvider = hospitalNumberProvider;
        this.actionHandler = actionHandler;
        this.clock = clock;
        this.logger = logger;
        this.connector = connector;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var attempt = 0;

        while (!stoppingToken.IsCancellationRequested)
        {
            var opts = options.Value;
            WebSocket? socket = null;
            try
            {
                var agentKey = opts.AgentKey?.Trim() ?? "";
                if (string.IsNullOrWhiteSpace(agentKey))
                    throw new InvalidOperationException("Agent:AgentKey configuration is required.");

                var ykiho = await hospitalNumberProvider.GetHospitalNumberAsync(stoppingToken);
                var wsUri = opts.BuildWebSocketUri(ykiho);
                logger.LogInformation("Connecting to relay server: {Uri} (attempt {Attempt})", wsUri, attempt + 1);
                socket = await connector(wsUri, agentKey, stoppingToken);

                attempt = 0;
                logger.LogInformation("Connected to relay server: {Uri}", wsUri);

                await RunSessionAsync(socket, opts, stoppingToken);

                if (!stoppingToken.IsCancellationRequested)
                    logger.LogWarning("Relay WebSocket session ended. Reconnecting...");
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                var delay = ComputeBackoffDelay(attempt, opts.ReconnectMinSeconds, opts.ReconnectMaxSeconds);
                logger.LogWarning(
                    ex,
                    "Hospital number lookup or relay connection failed. Retrying in {DelaySeconds}s (attempt {Attempt}).",
                    delay.TotalSeconds,
                    attempt + 1);

                attempt++;
                await DelaySafelyAsync(delay, stoppingToken);
            }
            finally
            {
                if (socket is not null)
                {
                    await CloseSafelyAsync(socket, "Agent shutting down");
                    socket.Dispose();
                }
            }
        }
    }

    internal static TimeSpan ComputeBackoffDelay(int attempt, int minSeconds, int maxSeconds)
    {
        var clampedMin = Math.Max(1, minSeconds);
        var clampedMax = Math.Max(clampedMin, maxSeconds);
        var exponent = Math.Clamp(attempt, 0, 10);
        var seconds = clampedMin * Math.Pow(2, exponent);
        return TimeSpan.FromSeconds(Math.Min(clampedMax, seconds));
    }

    private static async Task<WebSocket> DefaultConnectAsync(Uri uri, string agentKey, CancellationToken cancellationToken)
    {
        var client = new ClientWebSocket();
        try
        {
            client.Options.SetRequestHeader("X-Agent-Key", agentKey);
            await client.ConnectAsync(uri, cancellationToken);
            return client;
        }
        catch
        {
            client.Dispose();
            throw;
        }
    }

    private async Task RunSessionAsync(WebSocket socket, AgentOptions opts, CancellationToken stoppingToken)
    {
        using var sessionCts = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
        using var sendLock = new SemaphoreSlim(1, 1);

        var receiveTask = ReceiveLoopAsync(socket, sendLock, sessionCts.Token);
        var heartbeatTask = HeartbeatLoopAsync(socket, sendLock, opts.HeartbeatIntervalSeconds, sessionCts.Token);

        await Task.WhenAny(receiveTask, heartbeatTask);
        await sessionCts.CancelAsync();

        try
        {
            await Task.WhenAll(receiveTask, heartbeatTask);
        }
        catch (Exception ex) when (ex is OperationCanceledException or WebSocketException or IOException or ObjectDisposedException)
        {
        }
    }

    private async Task ReceiveLoopAsync(
        WebSocket socket,
        SemaphoreSlim sendLock,
        CancellationToken cancellationToken)
    {
        var buffer = new byte[8192];
        while (!cancellationToken.IsCancellationRequested && socket.State == WebSocketState.Open)
        {
            using var stream = new MemoryStream();
            WebSocketReceiveResult result;
            do
            {
                result = await socket.ReceiveAsync(buffer, cancellationToken);
                if (result.MessageType == WebSocketMessageType.Close)
                    return;

                if (result.Count > 0)
                    stream.Write(buffer, 0, result.Count);
            }
            while (!result.EndOfMessage);

            if (result.MessageType != WebSocketMessageType.Text || stream.Length == 0)
                continue;

            var json = Encoding.UTF8.GetString(stream.ToArray());
            HandleIncomingJson(socket, sendLock, json, cancellationToken);
        }
    }

    private async Task HeartbeatLoopAsync(
        WebSocket socket,
        SemaphoreSlim sendLock,
        int heartbeatIntervalSeconds,
        CancellationToken cancellationToken)
    {
        var interval = TimeSpan.FromSeconds(Math.Max(1, heartbeatIntervalSeconds));

        while (!cancellationToken.IsCancellationRequested && socket.State == WebSocketState.Open)
        {
            await Task.Delay(interval, clock, cancellationToken);

            await SendMessageAsync(
                socket,
                sendLock,
                new AgentMessage
                {
                    Type = AgentMessageTypes.Ping,
                    Timestamp = clock.GetUtcNow()
                },
                cancellationToken);
        }
    }

    private void HandleIncomingJson(
        WebSocket socket,
        SemaphoreSlim sendLock,
        string json,
        CancellationToken cancellationToken)
    {
        AgentMessage? message;
        try
        {
            message = JsonSerializer.Deserialize<AgentMessage>(json, JsonOptions);
        }
        catch (JsonException ex)
        {
            logger.LogWarning(ex, "Failed to deserialize incoming AgentMessage.");
            return;
        }

        if (message is null)
            return;

        if (string.Equals(message.Type, AgentMessageTypes.Ping, StringComparison.OrdinalIgnoreCase))
        {
            _ = SendPongSafelyAsync(socket, sendLock, cancellationToken);
            return;
        }

        if (string.Equals(message.Type, AgentMessageTypes.Pong, StringComparison.OrdinalIgnoreCase))
            return;

        if (string.Equals(message.Type, AgentMessageTypes.Request, StringComparison.OrdinalIgnoreCase))
        {
            if (message.Request is null)
            {
                logger.LogWarning("Received AgentMessage of type 'request' without Request payload.");
                return;
            }

            _ = ProcessRequestAsync(socket, sendLock, message.Request, cancellationToken);
        }
    }

    private async Task SendPongSafelyAsync(
        WebSocket socket,
        SemaphoreSlim sendLock,
        CancellationToken cancellationToken)
    {
        try
        {
            await SendMessageAsync(
                socket,
                sendLock,
                new AgentMessage
                {
                    Type = AgentMessageTypes.Pong,
                    Timestamp = clock.GetUtcNow()
                },
                cancellationToken);
        }
        catch (Exception ex) when (ex is OperationCanceledException or WebSocketException or IOException or ObjectDisposedException)
        {
            logger.LogDebug(ex, "Failed to send pong because the WebSocket session closed.");
        }
    }

    private async Task ProcessRequestAsync(
        WebSocket socket,
        SemaphoreSlim sendLock,
        AgentRequest request,
        CancellationToken cancellationToken)
    {
        AgentResponse response;
        try
        {
            response = await actionHandler.HandleAsync(request, cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            return;
        }
        catch (Exception ex)
        {
            logger.LogError(
                ex,
                "Unhandled exception while executing action '{Action}' for RequestId={RequestId}.",
                request.Action,
                request.RequestId);

            response = new AgentResponse
            {
                RequestId = request.RequestId,
                Success = false,
                StatusCode = 500,
                ErrorMessage = "에이전트 요청 처리 중 오류가 발생했습니다."
            };
        }

        try
        {
            await SendMessageAsync(
                socket,
                sendLock,
                new AgentMessage
                {
                    Type = AgentMessageTypes.Response,
                    Response = response,
                    Timestamp = clock.GetUtcNow()
                },
                cancellationToken);
        }
        catch (Exception ex) when (ex is OperationCanceledException or WebSocketException or IOException or ObjectDisposedException)
        {
            logger.LogWarning(
                ex,
                "Failed to send response for RequestId={RequestId} because the WebSocket session closed.",
                request.RequestId);
        }
    }

    private static async Task SendMessageAsync(
        WebSocket socket,
        SemaphoreSlim sendLock,
        AgentMessage message,
        CancellationToken cancellationToken)
    {
        var payload = JsonSerializer.SerializeToUtf8Bytes(message, JsonOptions);
        await sendLock.WaitAsync(cancellationToken);
        try
        {
            if (socket.State != WebSocketState.Open)
                return;

            await socket.SendAsync(payload, WebSocketMessageType.Text, endOfMessage: true, cancellationToken);
        }
        finally
        {
            sendLock.Release();
        }
    }

    private async Task DelaySafelyAsync(TimeSpan delay, CancellationToken cancellationToken)
    {
        try
        {
            await Task.Delay(delay, clock, cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
        }
    }

    private static async Task CloseSafelyAsync(WebSocket socket, string reason)
    {
        try
        {
            if (socket.State is WebSocketState.Open or WebSocketState.CloseReceived)
            {
                using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(2));
                await socket.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, reason, cts.Token);
            }
        }
        catch
        {
            socket.Abort();
        }
    }
}
