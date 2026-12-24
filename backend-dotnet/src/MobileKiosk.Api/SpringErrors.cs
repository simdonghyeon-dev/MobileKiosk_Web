using Microsoft.AspNetCore.Mvc;

namespace MobileKiosk.Api;

internal static class SpringErrors
{
    public static BadRequestObjectResult BadRequest(HttpContext context) => new(new
    {
        timestamp = DateTimeOffset.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff+00:00"),
        status = 400,
        error = "Bad Request",
        path = context.Request.Path.Value
    });
}
