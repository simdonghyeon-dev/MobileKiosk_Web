using Microsoft.AspNetCore.Mvc;
using MobileKiosk.Api.Hospitals;
using MobileKiosk.Api.Relay;

namespace MobileKiosk.Api.Controllers;

[ApiController]
public sealed class AgentWebSocketController(
    HospitalRegistryService registry,
    AgentHubService hub) : ControllerBase
{
    [HttpGet("/api/hospitals/{ykiho}/ws/agent")]
    public async Task Connect(string ykiho)
    {
        if (!HttpContext.WebSockets.IsWebSocketRequest)
        {
            Response.StatusCode = StatusCodes.Status400BadRequest;
            return;
        }

        var authentication = registry.AuthenticateAgent(ykiho, Request.Headers["X-Agent-Key"].ToString());
        if (authentication != AgentAuthenticationResult.Authorized)
        {
            Response.StatusCode = authentication == AgentAuthenticationResult.PendingApproval
                ? StatusCodes.Status403Forbidden : StatusCodes.Status401Unauthorized;
            return;
        }

        var hospital = registry.FindConfig(ykiho)!;
        if (!hub.CanAcceptConnection(hospital.Ykiho))
        {
            Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
            return;
        }

        using var webSocket = await HttpContext.WebSockets.AcceptWebSocketAsync();
        await hub.HandleAgentConnectionAsync(hospital.Ykiho, webSocket, HttpContext.RequestAborted);
    }
}
