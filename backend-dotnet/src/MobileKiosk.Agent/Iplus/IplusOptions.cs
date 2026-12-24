namespace MobileKiosk.Agent.Iplus;

public sealed class IplusOptions
{
    public const string SectionName = "Iplus";

    public bool UseMock { get; set; } = true;
    public string HospCode { get; set; } = "A1";
    public string ReceiptUserId { get; set; } = "UNTACT";
    public int WaitingCacheSeconds { get; set; } = 3;

    public string EffectiveHospCode => string.IsNullOrWhiteSpace(HospCode) ? "A1" : HospCode.Trim();

    public string EffectiveReceiptUserId
    {
        get
        {
            var userId = ReceiptUserId?.Trim();
            if (string.IsNullOrEmpty(userId))
                return "UNTACT";
            return userId.Length > 20 ? userId[..20] : userId;
        }
    }
}
