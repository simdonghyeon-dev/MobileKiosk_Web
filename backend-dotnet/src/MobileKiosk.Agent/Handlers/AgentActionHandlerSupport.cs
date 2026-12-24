using System.Text.Json;
using MobileKiosk.Agent.Iplus;
using MobileKiosk.Shared.Relay;

namespace MobileKiosk.Agent.Handlers;

internal static class AgentActionHandlerSupport
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public static bool TryDeserializePayload<T>(AgentRequest request, out T? payload) where T : class
    {
        payload = null;
        if (string.IsNullOrWhiteSpace(request.PayloadJson))
            return true;

        try
        {
            payload = JsonSerializer.Deserialize<T>(request.PayloadJson, JsonOptions);
            return true;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    public static string Serialize<T>(T value) => JsonSerializer.Serialize(value, JsonOptions);

    public static string NormalizePhone(string? phone) => IplusPhone.NormalizeDigits(phone);

    public static bool IsValidPhoneDigits(string phone) => phone.Length is >= 9 and <= 15;

    public static AgentResponse BadRequest(string requestId, string message) => new()
    {
        RequestId = requestId,
        Success = false,
        StatusCode = 400,
        ErrorMessage = message
    };

    public static AgentResponse ReceiptFailureResponse(string requestId, string message) => new()
    {
        RequestId = requestId,
        Success = true,
        StatusCode = 200,
        PayloadJson = Serialize(new HospitalReceiptResult
        {
            Success = false,
            Message = message
        })
    };
}
