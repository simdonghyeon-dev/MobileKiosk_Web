using MobileKiosk.Shared.Relay;

namespace MobileKiosk.Agent.Iplus;

public interface IWaitingStatusRepository
{
    Task<IReadOnlyList<WaitingStatusItem>> GetWaitingStatusAsync(
        string ykiho,
        string normalizedPhone,
        CancellationToken cancellationToken);
}
