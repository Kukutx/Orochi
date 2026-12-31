using System.Globalization;
using System.Text;
using Serilog.Core;
using Serilog.Events;

namespace AiNative.Api.Hosting;

/// <summary>
/// Writes line breaks and other control characters in logged values as visible escapes (\u000A), so that a request
/// path, a file name or another service's error message cannot add a forged line to the log. The console sink prints
/// text values as they are, and the request log gets the decoded path. Stack traces of exceptions keep their lines.
/// </summary>
internal sealed class SingleLineLogEnricher : ILogEventEnricher
{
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
