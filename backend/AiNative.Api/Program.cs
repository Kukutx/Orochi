using System.Globalization;
using AiNative.Api.Hosting;
using AiNative.Application;
using AiNative.Application.Platform;
using AiNative.Infrastructure;
using Microsoft.Extensions.Options;
using Serilog;

var builder = WebApplication.CreateBuilder(args);

builder.Host.UseSerilog((context, services, logger) => logger
    .ReadFrom.Configuration(context.Configuration)
    .ReadFrom.Services(services)
    .Enrich.FromLogContext()
    .Enrich.With<SingleLineLogEnricher>()
    .WriteTo.Console(outputTemplate: SingleLineLogEnricher.ConsoleTemplate, formatProvider: CultureInfo.InvariantCulture));

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddPlatformApi(builder.Configuration);
builder.Services.AddTelemetry(builder.Configuration);

var app = builder.Build();

try
{
    await app.MigrateDatabaseIfConfiguredAsync().ConfigureAwait(false);
    app.UsePlatformApi();
    // Work nobody asked for in a request (schedules, recovery) speaks the language of the deployment until it knows its workspace.
    CultureInfo.DefaultThreadCurrentUICulture = CultureInfo.GetCultureInfo(app.Services.GetRequiredService<IOptions<RegistrationOptions>>().Value.DefaultLanguage);
    await app.RunAsync().ConfigureAwait(false);
    return 0;
}
catch (OptionsValidationException ex)
{
    // 配置错误（例如缺少签名密钥）直接说明原因并以非零码退出，不再抛出未处理异常刷一屏堆栈。
    await Console.Error.WriteLineAsync($"The configuration is not valid, cannot start: {string.Join("; ", ex.Failures)}").ConfigureAwait(false);
    return 1;
}
