namespace MobileKiosk.Agent.Iplus;

internal static class IplusPhone
{
    public static string NormalizeDigits(string? phone) =>
        string.IsNullOrWhiteSpace(phone)
            ? ""
            : new string(phone.Where(char.IsDigit).ToArray());
}
