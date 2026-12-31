using System.Collections.Concurrent;
using System.Globalization;
using AiNative.Api.Hosting;
using AiNative.IntegrationTests.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;
using Serilog.Events;
using Serilog.Formatting.Display;

namespace AiNative.IntegrationTests;

public sealed class LogLineTests(PostgresFixture postgres) : IntegrationTest(postgres)
{
    private const string Forged = "[12:00:00 ERR] forged";

    [Fact]
    public async Task Text_from_outside_cannot_start_a_line_of_the_log()
    {
        var sink = new Sink();
        await using var host = Factory.WithWebHostBuilder(builder => builder
            .ConfigureTestServices(services => services.AddSingleton<ILogEventSink>(sink)));

        // The logger of this host, not the static one, which hosts of tests running at the same time replace.
        var logger = host.Services.GetRequiredService<Serilog.ILogger>();
        logger.Warning("HTTP {RequestMethod} {RequestPath} by {Name}", "GET", $"/a\r\n{Forged}\u001b[2K\u2028", "王经理");
        logger.Warning(new InvalidOperationException($"The server answered:\n{Forged}\u001b[2K"), "MCP request failed");

        var entries = sink.Entries.Where(entry => entry.Contains("forged")).ToList();
        entries.Should().HaveCount(2);
        entries[0].Should().EndWith($@"] HTTP GET /a\u000D\u000A{Forged}\u001B[2K\u2028 by 王经理{Environment.NewLine}");
        entries[1].Split(Environment.NewLine).Should().ContainInConsecutiveOrder(
            "    System.InvalidOperationException: The server answered:",
            $@"    {Forged}\u001B[2K");
    }

    /// <summary>Holds what the console would print.</summary>
    private sealed class Sink : ILogEventSink
    {
        private readonly MessageTemplateTextFormatter _console = new(SingleLineLogEnricher.ConsoleTemplate, CultureInfo.InvariantCulture);

        public ConcurrentQueue<string> Entries { get; } = new();

        public void Emit(LogEvent logEvent)
        {
            using var text = new StringWriter(CultureInfo.InvariantCulture);
            _console.Format(logEvent, text);
            Entries.Enqueue(text.ToString());
        }
    }
}
