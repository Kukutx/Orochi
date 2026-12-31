using AiNative.Domain.Localization;

namespace AiNative.UnitTests.Domain;

public sealed class TextsTests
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

        texts.Should().Equal("The permission crm.view is missing.", "Manca l’autorizzazione crm.view.", "缺少权限 crm.view。");
        L("auth.not_signed_in").Should().Be("未登录。", "a language ends with the work it was set for");
    }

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
