using System.Collections.Concurrent;
using AiNative.IntegrationTests.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;
using Serilog.Events;

namespace AiNative.IntegrationTests;

public sealed class LogLineTests(PostgresFixture postgres) : IntegrationTest(postgres)
{
    [Fact]
    public async Task A_logged_value_cannot_start_a_new_line()
    {
        var sink = new Sink();
        await using var host = Factory.WithWebHostBuilder(builder => builder
            .ConfigureTestServices(services => services.AddSingleton<ILogEventSink>(sink)));

        // The logger of this host, not the static one, which hosts of tests running at the same time replace.
        var logger = host.Services.GetRequiredService<Serilog.ILogger>();
        logger.Warning("HTTP {RequestMethod} {RequestPath} by {Name}", "GET", "/a\r\n[12:00:00 ERR] forged\u001b[2K\u2028", "王经理");

        sink.Messages.Should().ContainSingle(message => message.Contains("forged"))
            .Which.Should().Be("""HTTP "GET" "/a\u000D\u000A[12:00:00 ERR] forged\u001B[2K\u2028" by "王经理" """.TrimEnd());
    }

    private sealed class Sink : ILogEventSink
    {
        public ConcurrentQueue<string> Messages { get; } = new();

        public void Emit(LogEvent logEvent) => Messages.Enqueue(logEvent.RenderMessage(System.Globalization.CultureInfo.InvariantCulture));
    }
}
