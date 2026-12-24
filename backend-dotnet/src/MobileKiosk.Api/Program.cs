using System.Net;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Cors.Infrastructure;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using MobileKiosk.Api;
using MobileKiosk.Api.Hospitals;
using MobileKiosk.Api.Relay;
using MobileKiosk.Api.Sessions;

var isEnrollmentCommand = args.Length > 0 && args[0] is "--list-agent-enrollments" or "--approve-agent" or "--reject-agent";
var builder = WebApplication.CreateBuilder(isEnrollmentCommand ? [] : args);

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<HospitalRegistryService>();
builder.Services.AddSingleton<HospitalSettingsService>();
builder.Services.AddSingleton<AgentHubService>();
builder.Services.AddSingleton<ReceiptInFlightGuard>();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, cancellationToken) =>
    {
        var retrySeconds = context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter)
            ? Math.Max(1, (int)Math.Ceiling(retryAfter.TotalSeconds))
            : 15;
        context.HttpContext.Response.Headers.RetryAfter =
            retrySeconds.ToString(System.Globalization.CultureInfo.InvariantCulture);

        context.HttpContext.Response.ContentType = "application/json; charset=utf-8";
        await context.HttpContext.Response.WriteAsJsonAsync(
            new
            {
                success = false,
                message = "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요."
            },
            cancellationToken);
    };

    AddHospitalSlidingWindowPolicy(options, "waiting-status", "RateLimiting:WaitingStatusPerMinute", 30);
    AddHospitalSlidingWindowPolicy(options, "patient-search", "RateLimiting:PatientSearchPerMinute", 20);
    AddHospitalSlidingWindowPolicy(options, "receipt-create", "RateLimiting:ReceiptPerMinute", 20);
});

static void AddHospitalSlidingWindowPolicy(
    Microsoft.AspNetCore.RateLimiting.RateLimiterOptions options,
    string policyName,
    string configKey,
    int defaultPermitLimit)
{
    options.AddPolicy(policyName, context =>
    {
        var config = context.RequestServices.GetRequiredService<IConfiguration>();
        var permitLimit = Math.Max(1, config.GetValue<int?>(configKey) ?? defaultPermitLimit);
        var remoteIp = context.Connection.RemoteIpAddress;
        var clientIp = remoteIp is null
            ? "unknown"
            : (remoteIp.IsIPv4MappedToIPv6 ? remoteIp.MapToIPv4().ToString() : remoteIp.ToString());
        var partitionKey = $"{clientIp}:{context.GetRouteValue("ykiho")?.ToString()?.Trim().ToUpperInvariant() ?? ""}";

        return RateLimitPartition.GetSlidingWindowLimiter(
            partitionKey,
            _ => new SlidingWindowRateLimiterOptions
            {
                PermitLimit = permitLimit,
                Window = TimeSpan.FromMinutes(1),
                SegmentsPerWindow = 4,
                QueueLimit = 0,
                AutoReplenishment = true
            });
    });
}
builder.Services.AddOptions<ForwardedHeadersOptions>()
    .Configure<IConfiguration>((options, configuration) =>
    {
        options.ForwardedHeaders =
            ForwardedHeaders.XForwardedFor |
            ForwardedHeaders.XForwardedProto |
            ForwardedHeaders.XForwardedHost;

        var section = configuration.GetSection("ForwardedHeaders");
        var forwardLimit = section.GetValue<int?>("ForwardLimit");
        if (forwardLimit is > 0)
        {
            options.ForwardLimit = forwardLimit.Value;
        }

        foreach (var proxy in section.GetSection("KnownProxies").Get<string[]>() ?? [])
        {
            var trimmed = proxy?.Trim();
            if (!string.IsNullOrEmpty(trimmed) && IPAddress.TryParse(trimmed, out var ip))
            {
                options.KnownProxies.Add(ip);
                if (ip.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork)
                {
                    options.KnownProxies.Add(ip.MapToIPv6());
                }
                else if (ip.IsIPv4MappedToIPv6)
                {
                    options.KnownProxies.Add(ip.MapToIPv4());
                }
            }
        }

        foreach (var network in section.GetSection("KnownNetworks").Get<string[]>() ?? [])
        {
            var trimmed = network?.Trim();
            if (!string.IsNullOrEmpty(trimmed) && System.Net.IPNetwork.TryParse(trimmed, out var ipNetwork))
            {
                options.KnownIPNetworks.Add(ipNetwork);
                if (ipNetwork.BaseAddress.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork)
                {
                    options.KnownIPNetworks.Add(
                        new System.Net.IPNetwork(ipNetwork.BaseAddress.MapToIPv6(), 96 + ipNetwork.PrefixLength));
                }
            }
        }
    });
builder.Services.AddControllers(options =>
{
    options.SuppressImplicitRequiredAttributeForNonNullableReferenceTypes = true;
}).AddJsonOptions(options =>
{
    options.JsonSerializerOptions.PropertyNameCaseInsensitive = false;
});
builder.Services.Configure<ApiBehaviorOptions>(options =>
{
    options.InvalidModelStateResponseFactory = context => SpringErrors.BadRequest(context.HttpContext);
});

builder.Services.AddCors();
builder.Services.AddOptions<CorsOptions>()
    .Configure<IConfiguration>((options, configuration) =>
    {
        var allowedOrigins = configuration
            .GetSection("Cors:AllowedOrigins")
            .Get<string[]>()?
            .Where(origin => !string.IsNullOrWhiteSpace(origin))
            .Select(origin => origin.Trim().TrimEnd('/'))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray() ?? [];

        options.AddDefaultPolicy(policy =>
        {
            if (allowedOrigins.Length > 0 && !allowedOrigins.Contains("*", StringComparer.Ordinal))
            {
                policy.WithOrigins(allowedOrigins).AllowAnyMethod().AllowAnyHeader();
            }
            else
            {
                policy.SetIsOriginAllowed(_ => true).AllowAnyMethod().AllowAnyHeader();
            }
        });
    });

var app = builder.Build();
var hospitalRegistry = app.Services.GetRequiredService<HospitalRegistryService>();
if (isEnrollmentCommand)
{
    try
    {
        if (args[0] == "--list-agent-enrollments" && args.Length == 1)
        {
            foreach (var pending in hospitalRegistry.GetPendingEnrollments())
                Console.WriteLine($"{pending.RegistrationId}\t{pending.Name}\t{pending.Ykiho}");
        }
        else if (args.Length == 3 && args[0] is "--approve-agent" or "--reject-agent")
        {
            hospitalRegistry.ResolveEnrollment(args[1], args[2], args[0] == "--approve-agent");
            Console.WriteLine("Agent enrollment updated.");
        }
        else
        {
            Console.Error.WriteLine("Usage: --list-agent-enrollments | --approve-agent <registration-id> <ykiho> | --reject-agent <registration-id> <ykiho>");
            Environment.ExitCode = 1;
        }
    }
    finally
    {
        await app.DisposeAsync();
    }
    return;
}

app.UseForwardedHeaders();
app.Use(async (context, next) =>
{
    if (HttpMethods.IsOptions(context.Request.Method) &&
        context.Request.Headers.ContainsKey("Origin") &&
        context.Request.Headers.ContainsKey("Access-Control-Request-Method"))
    {
        context.Response.OnStarting(() =>
        {
            if (context.Response.StatusCode == StatusCodes.Status204NoContent)
                context.Response.StatusCode = StatusCodes.Status200OK;
            return Task.CompletedTask;
        });
    }
    await next();
});
app.UseCors();
app.UseRateLimiter();
app.UseWebSockets();
app.MapGet("/health", () => Results.Ok(new { status = "ok" }));
app.MapControllers();
app.Run();

public partial class Program;
