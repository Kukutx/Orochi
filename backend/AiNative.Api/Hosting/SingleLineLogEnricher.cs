using System.Globalization;
using System.Text;
using Serilog.Core;
using Serilog.Events;

namespace AiNative.Api.Hosting;

/// <summary>
/// Keeps a request path, a file name or another service's error message from adding a forged line to the log. The
/// console sink prints text as it is, and both the request log and exception messages hold text from outside.
/// Line breaks and other control characters in logged values become visible escapes (\u000A). An exception keeps its
/// lines, but each is indented, so only a real entry starts at the edge.
/// </summary>
internal sealed class SingleLineLogEnricher : ILogEventEnricher
{
    /// <summary>Serilog's default console template, with the indented exception in place of <c>{Exception}</c>.</summary>
    public const string ConsoleTemplate = "[{Timestamp:HH:mm:ss} {Level:u3}] {Message:lj}{NewLine}{" + ExceptionText + "}";

    private const string ExceptionText = "ExceptionText";
    private const string Indent = "    ";

    private static readonly string[] LineBreaks = ["\r\n", "\n", "\r", "\u0085", "\u2028", "\u2029"];

    public void Enrich(LogEvent logEvent, ILogEventPropertyFactory propertyFactory)
    {
        List<LogEventProperty>? escaped = null;
        foreach (var (name, value) in logEvent.Properties)
        {
            if (value is ScalarValue { Value: string text } && text.Any(MustEscape))
            {
                (escaped ??= []).Add(new LogEventProperty(name, new ScalarValue(Escape(text))));
            }
        }

        foreach (var property in escaped ?? [])
        {
            logEvent.AddOrUpdateProperty(property);
        }

        if (logEvent.Exception is { } exception)
        {
            var lines = exception.ToString().Split(LineBreaks, StringSplitOptions.None);
            var indented = string.Concat(lines.Select(line => Indent + Escape(line) + Environment.NewLine));
            logEvent.AddOrUpdateProperty(new LogEventProperty(ExceptionText, new ScalarValue(indented)));
        }
    }

    private static bool MustEscape(char character) =>
        char.IsControl(character) || character is '\u2028' or '\u2029';

    private static string Escape(string text)
    {
        var result = new StringBuilder(text.Length + 16);
        foreach (var character in text)
        {
            if (MustEscape(character))
            {
                result.Append(CultureInfo.InvariantCulture, $"\\u{(int)character:X4}");
            }
            else
            {
                result.Append(character);
            }
        }

        return result.ToString();
    }
}
