namespace MobileKiosk.Shared.Relay;

public static class SharedNameMasker
{
    public static string Mask(string? name)
    {
        var trimmed = name?.Trim() ?? "";
        return trimmed.Length switch
        {
            0 => "",
            1 => "*",
            2 => $"{trimmed[0]}*",
            _ => $"{trimmed[0]}{new string('*', trimmed.Length - 2)}{trimmed[^1]}"
        };
    }
}
