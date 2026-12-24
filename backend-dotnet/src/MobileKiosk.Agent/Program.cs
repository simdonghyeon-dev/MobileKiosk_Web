using MobileKiosk.Agent;
using MobileKiosk.Agent.Handlers;
using MobileKiosk.Agent.Iplus;
using MobileKiosk.Agent.Relay;

var builder = Host.CreateApplicationBuilder(args);

builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true, reloadOnChange: true);

builder.Services.Configure<AgentOptions>(builder.Configuration.GetSection(AgentOptions.SectionName));
builder.Services.Configure<IplusOptions>(builder.Configuration.GetSection(IplusOptions.SectionName));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddMemoryCache();

var iplusOptions = builder.Configuration.GetSection(IplusOptions.SectionName).Get<IplusOptions>() ?? new IplusOptions();
if (iplusOptions.UseMock)
{
    builder.Services.AddSingleton<IHospitalNumberProvider, ConfiguredHospitalNumberProvider>();
    builder.Services.AddSingleton<IAgentActionHandler, MockAgentActionHandler>();
}
else
{
    builder.Services.AddSingleton<IIplusConnectionFactory, IplusConnectionFactory>();
    builder.Services.AddSingleton<IHospitalNumberProvider, SqlHospitalNumberProvider>();
    builder.Services.AddSingleton<IIplusReceiptRepository, SqlIplusReceiptRepository>();
    builder.Services.AddSingleton<IWaitingStatusRepository, SqlWaitingStatusRepository>();
    builder.Services.AddSingleton<IAgentActionHandler, IplusAgentActionHandler>();
}

builder.Services.AddHostedService<AgentWebSocketWorker>();

var host = builder.Build();
await host.RunAsync();
