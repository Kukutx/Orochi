namespace AiNative.Domain.Localization;

/// <summary>
/// The languages of the product: one for each file in Localization/Messages. A new file adds its language, no code changes.
/// </summary>
public static class Languages
{
    /// <summary>
    /// Used when somebody asks for a language there is no file for.
    /// </summary>
    public const string Fallback = "en";

    public static IReadOnlyList<string> Supported { get; } = [.. Texts.Files.Keys.Order(StringComparer.Ordinal)];

    /// <summary>
    /// The supported language with exactly this tag (any casing), or null. For settings, where a wrong value is an error.
    /// </summary>
    public static string? Normalize(string? tag)
        => Supported.FirstOrDefault(l => string.Equals(l, tag?.Trim(), StringComparison.OrdinalIgnoreCase));

    /// <summary>
    /// The first wanted language there is a file for: it-CH finds it, zh-TW finds zh-CN. Null when there is none.
    /// </summary>
    public static string? Match(IEnumerable<string?> tags)
    {
        foreach (var tag in tags)
        {
            if (tag is not null && (Normalize(tag) ?? Supported.FirstOrDefault(l => SameLanguage(l, tag))) is { } found)
            {
                return found;
            }
        }

        return null;
    }

    private static bool SameLanguage(string a, string b)
        => a.AsSpan(0, Primary(a)).Equals(b.AsSpan(0, Primary(b)), StringComparison.OrdinalIgnoreCase);

    private static int Primary(string tag) => tag.IndexOf('-', StringComparison.Ordinal) is var dash and >= 0 ? dash : tag.Length;
}
