using System.Text.RegularExpressions;
using AiNative.Domain.Localization;

namespace AiNative.UnitTests.Domain;

public sealed partial class TextsTests
{
    [Fact]
    public async Task A_text_follows_the_language_of_the_flow_it_is_read_in()
    {
        L("auth.not_signed_in").Should().Be("未登录。");

        async Task<string> InAsync(string language)
        {
            Use(language);
            await Task.Yield();
            return L("auth.missing_permission", ("feature", "crm.view"));
        }

        var texts = await Task.WhenAll(InAsync("en"), InAsync("it"), InAsync("zh-CN"));

        texts.Should().Equal("The permission crm.view is missing.", "Manca il permesso crm.view.", "缺少权限 crm.view。");
        L("auth.not_signed_in").Should().Be("未登录。", "a language ends with the work it was set for");
    }

    [Theory]
    [InlineData("O'Brien")]
    [InlineData("a''b")]
    [InlineData("'{x}'")]
    [InlineData("{feature} <b>")]
    public void What_a_member_typed_stays_as_it_is(string typed)
        => L("auth.missing_permission", ("feature", typed)).Should().Be($"缺少权限 {typed}。");

    [Fact]
    public async Task Every_text_can_be_formatted_in_every_language()
    {
        await Task.Run(() =>
        {
            foreach (var language in Languages.Supported)
            {
                Use(language);
                foreach (var (key, text) in Texts.Files[language])
                {
                    var values = Parameters().Matches(text).Select(m => m.Groups[1].Value).Distinct().Select(name => (name, (object?)1234)).ToArray();
                    var spoken = values.Length == 0 ? L(key) : L(key, values);
                    Parameters().IsMatch(spoken).Should().BeFalse($"{language} {key} has no parameter left open: {spoken}");
                    spoken.Should().NotContain("'{'", $"{language} {key} shows its braces as they are");
                }
            }
        }, TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task A_number_takes_the_plural_and_the_digits_of_the_language()
    {
        string Limit(string language, int max)
        {
            Use(language);
            return L("crm.stagesMax", ("max", max));
        }

        await Task.Run(() =>
        {
            Limit("en", 1).Should().Be("At most 1 sales stage.");
            Limit("it", 20).Should().Be("Al massimo 20 fasi di vendita.");
            Limit("zh-CN", 20).Should().Be("销售阶段最多 20 个。");
        }, TestContext.Current.CancellationToken);
    }

    [GeneratedRegex(@"\{(\w+)[,}]")]
    private static partial Regex Parameters();

    [Fact]
    public async Task An_unknown_language_reads_English()
    {
        await Task.Run(() =>
        {
            Use("pt-BR");
            L("auth.not_signed_in").Should().Be("You are not signed in.");
        }, TestContext.Current.CancellationToken);
    }

    [Theory]
    [InlineData("it-CH", "it")]
    [InlineData("zh-TW", "zh-CN")]
    [InlineData("EN", "en")]
    [InlineData("item", null)]
    [InlineData("", null)]
    public void A_wanted_language_finds_the_file_that_speaks_it(string tag, string? expected)
    {
        Languages.Match(["xx", null, tag]).Should().Be(expected);
        Languages.Normalize(tag).Should().Be(expected == "en" ? "en" : null, "settings take exact tags only");
    }
}
