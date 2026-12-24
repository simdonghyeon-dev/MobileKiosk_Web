using System.Collections.Concurrent;

namespace MobileKiosk.Api.Sessions;

public sealed class ReceiptInFlightGuard
{
    private readonly ConcurrentDictionary<string, byte> inFlightKeys = new(StringComparer.OrdinalIgnoreCase);

    public IDisposable? TryAcquire(string key)
    {
        if (!inFlightKeys.TryAdd(key, 0))
            return null;

        return new Lease(this, key);
    }

    private void Release(string key) => inFlightKeys.TryRemove(key, out _);

    private sealed class Lease(ReceiptInFlightGuard owner, string key) : IDisposable
    {
        private ReceiptInFlightGuard? owner = owner;

        public void Dispose() => Interlocked.Exchange(ref owner, null)?.Release(key);
    }
}
