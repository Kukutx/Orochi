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
    public static string L(string key)
    {
        var text = Find(key);
        // Braces that belong to the text stand in apostrophes in the file, as in "'{'\"region\": \"North\"'}'".
        return text.Contains('\'', StringComparison.Ordinal) ? Formatter.FormatMessage(text, new Dictionary<string, object?>(), CultureInfo.GetCultureInfo(Language)) : text;
    }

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
    /// Several names or values in one sentence: “A, B, C”.
    /// </summary>
    public static string Listed(IEnumerable<string> items) => string.Join(L("common.listSeparator"), items);

    /// <summary>
    /// Several messages one after another.
    /// </summary>
    public static string Messages(IEnumerable<string> messages) => string.Join(L("common.messageSeparator"), messages);

    /// <summary>
    /// Several statements without a full stop in one sentence: “A; B; C”.
    /// </summary>
    public static string Clauses(IEnumerable<string> clauses) => string.Join(L("common.clauseSeparator"), clauses);

    /// <summary>
    /// A name in the quotation marks of the language.
    /// </summary>
    public static string Quoted(string name) => L("common.quoted", ("name", name));

    /// <summary>
    /// The text of a key in every language, for what people type or what was stored earlier in another one.
    /// </summary>
    public static IEnumerable<string> InEveryLanguage(string key) => Languages.Supported.Select(language => Files[language][key]);

    /// <summary>
    /// The texts of a key as JSON (language → text), for a statement that writes to several workspaces at once.
    /// </summary>
    public static string JsonByLanguage(string key) => JsonSerializer.Serialize(Languages.Supported.ToDictionary(language => language, language => Files[language][key]));

    /// <summary>
    /// Makes everything that follows in this flow (calls, tasks started from it) speak the language.
    /// Inside an async method the change ends with that method, so call it where the work itself is started.
    /// </summary>
    public static void Use(string language) => CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo(language);

    /// <summary>
    /// A text in another language than that of the flow, which stays as it is.
    /// </summary>
    public static string In(string language, Func<string> text)
    {
        var before = CultureInfo.CurrentUICulture;
        Use(language);
        try
        {
            return text();
        }
        finally
        {
            CultureInfo.CurrentUICulture = before;
        }
    }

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
