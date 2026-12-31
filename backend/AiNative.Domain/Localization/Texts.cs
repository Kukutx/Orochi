using System.Collections.Frozen;
using System.Globalization;
using System.Text.Json;
using Jeffijoe.MessageFormat;

namespace AiNative.Domain.Localization;

/// <summary>
/// The texts people read, by language: Messages/{language}.json holds them as area → key → text in ICU MessageFormat,
/// the same format as the apps use (packages/i18n). `pnpm i18n:check` compares the languages and finds unused or unknown keys.
/// The language is <see cref="CultureInfo.CurrentUICulture"/>, set for each request, hub call and background run. Dates and
/// numbers for the model and for data keep the invariant culture, so CurrentCulture stays as it is.
/// </summary>
public static class Texts
{
    private const string Prefix = "messages.";
    private static readonly MessageFormatter Formatter = new();

    internal static FrozenDictionary<string, FrozenDictionary<string, string>> Files { get; } = Load();

    /// <summary>
    /// The language in use: the current UI culture, or English when there is no file for it.
    /// </summary>
    public static string Language => Languages.Match([CultureInfo.CurrentUICulture.Name]) ?? Languages.Fallback;

    /// <summary>
    /// The text of a key in the current language. Named L because it stands in front of every message.
    /// </summary>
    public static string L(string key) => Find(key);

    public static string L(string key, params ReadOnlySpan<(string Name, object? Value)> values)
    {
        var arguments = new Dictionary<string, object?>(values.Length, StringComparer.Ordinal);
        foreach (var (name, value) in values)
        {
            // The formatter reads '' in the finished text as one apostrophe, also in what a member typed.
            arguments[name] = value is string text ? text.Replace("'", "''", StringComparison.Ordinal) : value;
        }

        // The culture decides the plural form.
        return Formatter.FormatMessage(Find(key), arguments, CultureInfo.GetCultureInfo(Language));
    }

    /// <summary>
    /// Makes everything that follows in this flow (calls, tasks started from it) speak the language.
    /// Inside an async method the change ends with that method, so call it where the work itself is started.
    /// </summary>
    public static void Use(string language) => CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo(language);

    private static string Find(string key)
        => Files[Language].TryGetValue(key, out var text) || Files[Languages.Fallback].TryGetValue(key, out text)
            ? text
            : throw new KeyNotFoundException($"There is no text '{key}'.");

    private static FrozenDictionary<string, FrozenDictionary<string, string>> Load()
    {
        var assembly = typeof(Texts).Assembly;
        return assembly.GetManifestResourceNames()
            .Where(name => name.StartsWith(Prefix, StringComparison.Ordinal))
            .ToFrozenDictionary(name => name[Prefix.Length..], name =>
            {
                using var stream = assembly.GetManifestResourceStream(name)!;
                return JsonSerializer.Deserialize<Dictionary<string, Dictionary<string, string>>>(stream)!
                    .SelectMany(area => area.Value, (area, text) => KeyValuePair.Create($"{area.Key}.{text.Key}", text.Value))
                    .ToFrozenDictionary(StringComparer.Ordinal);
            }, StringComparer.Ordinal);
    }
}
