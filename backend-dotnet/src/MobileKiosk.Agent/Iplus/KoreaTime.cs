namespace MobileKiosk.Agent.Iplus;

internal static class KoreaTime
{
    private static readonly TimeZoneInfo Zone = ResolveKoreaTimeZone();

    public static DateTimeOffset Now(TimeProvider clock) =>
        TimeZoneInfo.ConvertTime(clock.GetUtcNow(), Zone);

    private static TimeZoneInfo ResolveKoreaTimeZone()
    {
        foreach (var id in new[] { "Korea Standard Time", "Asia/Seoul" })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
        }

        return TimeZoneInfo.CreateCustomTimeZone("KST", TimeSpan.FromHours(9), "Korea Standard Time", "Korea Standard Time");
    }
}
