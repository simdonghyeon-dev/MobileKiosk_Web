using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using MobileKiosk.Shared.Relay;

namespace MobileKiosk.Api.Relay;

public sealed class AgentHubService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly Lock connectionGate = new();
    private readonly ConcurrentDictionary<string, ConnectionSession> sessions = new(StringComparer.OrdinalIgnoreCase);
    private readonly ConcurrentDictionary<string, PendingRequest> pendingRequests = new();
    private readonly TimeProvider clock;
    private readonly RelayOptions options;
    private readonly ILogger<AgentHubService> logger;

    public AgentHubService(
        IConfiguration configuration,
        TimeProvider clock,
        ILogger<AgentHubService> logger)
    {
        this.clock = clock;
        this.logger = logger;
        options = configuration.GetSection("Relay").Get<RelayOptions>() ?? new RelayOptions();
    }

    public int ConnectedCount => sessions.Count;

    public bool IsConnected(string? ykiho)
    {
        var normalized = NormalizeYkiho(ykiho);
        return !string.IsNullOrEmpty(normalized) &&
               sessions.TryGetValue(normalized, out var session) &&
               session.Socket.State == WebSocketState.Open;
    }

    public bool CanAcceptConnection(string ykiho)
    {
        var normalized = NormalizeYkiho(ykiho);
        if (string.IsNullOrEmpty(normalized))
            return false;

        lock (connectionGate)
        {
            if (sessions.ContainsKey(normalized))
                return true;

            return sessions.Count < Math.Max(1, options.MaxConnectedAgents);
        }
    }

    public async Task HandleAgentConnectionAsync(
        string ykiho,
        WebSocket socket,
        CancellationToken cancellationToken = default)
    {
        var normalized = NormalizeYkiho(ykiho);
        if (string.IsNullOrEmpty(normalized))
            return;

        ConnectionSession? previousSession = null;
        var session = new ConnectionSession(normalized, socket, clock.GetUtcNow());

        lock (connectionGate)
        {
            if (!sessions.ContainsKey(normalized) &&
                sessions.Count >= Math.Max(1, options.MaxConnectedAgents))
            {
                return;
            }

            sessions.TryGetValue(normalized, out previousSession);
            sessions[normalized] = session;
        }

        if (previousSession is not null)
        {
            FailPendingRequestsForSession(previousSession, "병원 에이전트 연결이 새 세션으로 교체되었습니다.");
            await CloseSafelyAsync(previousSession.Socket, "Replaced by newer agent connection");
            previousSession.Dispose();
        }

        using var linkedCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        try
        {
            var receiveTask = ReceiveLoopAsync(session, linkedCts.Token);
            var heartbeatTask = HeartbeatLoopAsync(session, linkedCts.Token);

            await Task.WhenAny(receiveTask, heartbeatTask);
            await linkedCts.CancelAsync();

            try
            {
                await Task.WhenAll(receiveTask, heartbeatTask);
            }
            catch (Exception ex) when (ex is OperationCanceledException or WebSocketException or IOException or ObjectDisposedException or InvalidOperationException)
            {
            }
        }
        finally
        {
            lock (connectionGate)
            {
                if (sessions.TryGetValue(normalized, out var current) && ReferenceEquals(current, session))
                    sessions.TryRemove(normalized, out _);
            }

            FailPendingRequestsForSession(session, "병원 에이전트와의 연결이 종료되었습니다.");

            await CloseSafelyAsync(socket, "Agent disconnected");
            session.Dispose();
        }
    }

    public async Task<AgentResponse> SendAsync(
        string ykiho,
        AgentRequest request,
        CancellationToken cancellationToken = default)
    {
        var normalized = NormalizeYkiho(ykiho);
        if (string.IsNullOrEmpty(normalized) ||
            !sessions.TryGetValue(normalized, out var session) ||
            session.Socket.State != WebSocketState.Open)
        {
            LogRelayFailure(normalized, request.Action, request.RequestId, StatusCodes.Status503ServiceUnavailable);
            return new AgentResponse
            {
                RequestId = request.RequestId,
                Success = false,
                StatusCode = StatusCodes.Status503ServiceUnavailable,
                ErrorMessage = "병원 에이전트가 연결되어 있지 않습니다."
            };
        }

        var tcs = new TaskCompletionSource<AgentResponse>(TaskCreationOptions.RunContinuationsAsynchronously);
        if (!pendingRequests.TryAdd(request.RequestId, new PendingRequest(normalized, session, tcs)))
        {
            return new AgentResponse
            {
                RequestId = request.RequestId,
                Success = false,
                StatusCode = StatusCodes.Status500InternalServerError,
                ErrorMessage = "중복된 요청 식별자입니다."
            };
        }

        try
        {
            var message = new AgentMessage
            {
                Type = AgentMessageTypes.Request,
                Request = request,
                Timestamp = clock.GetUtcNow()
            };

            await SendMessageAsync(session, message, cancellationToken);

            var timeoutSeconds = Math.Max(1, options.RequestTimeoutSeconds);
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(timeoutSeconds));

            var response = await tcs.Task.WaitAsync(timeoutCts.Token);
            if (!response.Success)
            {
                LogRelayFailure(normalized, request.Action, request.RequestId, response.StatusCode);
            }
            return response;
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            LogRelayFailure(normalized, request.Action, request.RequestId, StatusCodes.Status504GatewayTimeout);
            return new AgentResponse
            {
                RequestId = request.RequestId,
                Success = false,
                StatusCode = StatusCodes.Status504GatewayTimeout,
                ErrorMessage = "병원 에이전트 응답 시간이 초과되었습니다."
            };
        }
        catch (Exception ex) when (ex is WebSocketException or IOException or ObjectDisposedException or InvalidOperationException)
        {
            LogRelayFailure(normalized, request.Action, request.RequestId, StatusCodes.Status503ServiceUnavailable);
            return new AgentResponse
            {
                RequestId = request.RequestId,
                Success = false,
                StatusCode = StatusCodes.Status503ServiceUnavailable,
                ErrorMessage = "병원 에이전트와의 연결이 끊어졌습니다."
            };
        }
        finally
        {
            pendingRequests.TryRemove(request.RequestId, out _);
        }
    }

    private async Task ReceiveLoopAsync(ConnectionSession session, CancellationToken cancellationToken)
    {
        var buffer = new byte[8192];
        while (!cancellationToken.IsCancellationRequested && session.Socket.State == WebSocketState.Open)
        {
            using var stream = new MemoryStream();
            WebSocketReceiveResult result;
            do
            {
                result = await session.Socket.ReceiveAsync(buffer, cancellationToken);
                if (result.MessageType == WebSocketMessageType.Close)
                    return;

                if (result.Count > 0)
                    stream.Write(buffer, 0, result.Count);
            }
            while (!result.EndOfMessage);

            session.UpdateLastSeen(clock.GetUtcNow());

            if (result.MessageType != WebSocketMessageType.Text || stream.Length == 0)
                continue;

            var json = Encoding.UTF8.GetString(stream.ToArray());
            DispatchIncomingJson(session, json);
        }
    }

    private async Task HeartbeatLoopAsync(ConnectionSession session, CancellationToken cancellationToken)
    {
        var interval = TimeSpan.FromSeconds(Math.Max(1, options.HeartbeatIntervalSeconds));
        var idleTimeout = TimeSpan.FromSeconds(Math.Max(5, options.IdleTimeoutSeconds));

        while (!cancellationToken.IsCancellationRequested && session.Socket.State == WebSocketState.Open)
        {
            await Task.Delay(interval, clock, cancellationToken);

            if (clock.GetUtcNow() - session.LastSeenUtc > idleTimeout)
            {
                await CloseSafelyAsync(session.Socket, "Agent heartbeat timeout");
                return;
            }

            await SendMessageAsync(
                session,
                new AgentMessage
                {
                    Type = AgentMessageTypes.Ping,
                    Timestamp = clock.GetUtcNow()
                },
                cancellationToken);
        }
    }

    private void DispatchIncomingJson(ConnectionSession session, string json)
    {
        AgentMessage? message;
        try
        {
            message = JsonSerializer.Deserialize<AgentMessage>(json, JsonOptions);
        }
        catch (JsonException)
        {
            return;
        }

        if (message is null)
            return;

        if (string.Equals(message.Type, AgentMessageTypes.Pong, StringComparison.OrdinalIgnoreCase))
            return;

        var response = message.Response;
        if (response is null && !string.IsNullOrEmpty(json))
        {
            try
            {
                var direct = JsonSerializer.Deserialize<AgentResponse>(json, JsonOptions);
                if (direct is not null && !string.IsNullOrEmpty(direct.RequestId))
                    response = direct;
            }
            catch (JsonException)
            {
            }
        }

        if (response is not null && pendingRequests.TryGetValue(response.RequestId, out var pending))
        {
            if (!ReferenceEquals(pending.Session, session) ||
                !string.Equals(pending.Ykiho, session.Ykiho, StringComparison.OrdinalIgnoreCase))
                return;

            if (pendingRequests.TryRemove(response.RequestId, out var removed))
            {
                removed.CompletionSource.TrySetResult(response);
            }
        }
    }

    private void FailPendingRequestsForSession(ConnectionSession session, string errorMessage)
    {
        foreach (var pair in pendingRequests)
        {
            if (!ReferenceEquals(pair.Value.Session, session))
                continue;

            if (pendingRequests.TryRemove(pair.Key, out var removed))
            {
                removed.CompletionSource.TrySetResult(new AgentResponse
                {
                    RequestId = pair.Key,
                    Success = false,
                    StatusCode = StatusCodes.Status503ServiceUnavailable,
                    ErrorMessage = errorMessage
                });
            }
        }
    }

    private static async Task SendMessageAsync(
        ConnectionSession session,
        AgentMessage message,
        CancellationToken cancellationToken)
    {
        var payload = JsonSerializer.SerializeToUtf8Bytes(message, JsonOptions);
        await session.AcquireSendLockAsync(cancellationToken);
        try
        {
            if (session.Socket.State != WebSocketState.Open)
                throw new WebSocketException("Agent WebSocket is no longer open.");

            await session.Socket.SendAsync(payload, WebSocketMessageType.Text, endOfMessage: true, cancellationToken);
        }
        finally
        {
            session.ReleaseSendLock();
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

    private void LogRelayFailure(string ykiho, string action, string requestId, int statusCode)
    {
        if (statusCode is StatusCodes.Status502BadGateway
            or StatusCodes.Status503ServiceUnavailable
            or StatusCodes.Status504GatewayTimeout)
        {
            logger.LogWarning(
                "Agent relay failed. Ykiho={Ykiho}, Action={Action}, RequestId={RequestId}, StatusCode={StatusCode}",
                ykiho,
                action,
                requestId,
                statusCode);
        }
    }

    private static string NormalizeYkiho(string? ykiho) => ykiho?.Trim() ?? "";

    private sealed record PendingRequest(
        string Ykiho,
        ConnectionSession Session,
        TaskCompletionSource<AgentResponse> CompletionSource);

    private sealed class ConnectionSession(string ykiho, WebSocket socket, DateTimeOffset lastSeenUtc) : IDisposable
    {
        private readonly Lock sendGate = new();
        private readonly SemaphoreSlim sendLock = new(1, 1);
        private long lastSeenTicks = lastSeenUtc.UtcTicks;
        private bool disposed;

        public string Ykiho { get; } = ykiho;
        public WebSocket Socket { get; } = socket;

        public DateTimeOffset LastSeenUtc =>
            new(Interlocked.Read(ref lastSeenTicks), TimeSpan.Zero);

        public void UpdateLastSeen(DateTimeOffset now) =>
            Interlocked.Exchange(ref lastSeenTicks, now.UtcTicks);

        public Task AcquireSendLockAsync(CancellationToken cancellationToken)
        {
            lock (sendGate)
            {
                if (disposed)
                    throw new ObjectDisposedException(nameof(ConnectionSession));
                return sendLock.WaitAsync(cancellationToken);
            }
        }

        public void ReleaseSendLock()
        {
            lock (sendGate)
            {
                if (!disposed)
                    sendLock.Release();
            }
        }

        public void Dispose()
        {
            lock (sendGate)
            {
                if (disposed)
                    return;
                disposed = true;
                sendLock.Dispose();
            }
        }
    }
}
