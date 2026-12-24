using MobileKiosk.Shared.Relay;

namespace MobileKiosk.Agent.Handlers;

public interface IAgentActionHandler
{
    Task<AgentResponse> HandleAsync(AgentRequest request, CancellationToken cancellationToken);
}
