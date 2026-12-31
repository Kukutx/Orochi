using AiNative.Application.Crm;
using AiNative.Domain.Crm;

namespace AiNative.UnitTests.Application;

public sealed class CrmImportTargetsTests
{
    [Theory]
    [InlineData("zh-CN")]
    [InlineData("en")]
    [InlineData("it")]
    public async Task Headers_are_recognised_in_every_language_whatever_the_member_reads(string language)
    {
        await Task.Run(() =>
        {
            Use(language);
            foreach (var other in Languages.Supported)
            {
                foreach (var type in new[] { CrmRecordType.Company, CrmRecordType.Contact })
                {
                    var targets = InLanguage(other, type);
                    CrmImportTargets.Suggest(type, [.. targets.Select(t => t.Label)], []).Should().Equal(targets.Select(t => t.Key), $"{type} in {other}");
                }
            }
        }, TestContext.Current.CancellationToken);
    }

    private static List<(string Key, string Label)> InLanguage(string language, CrmRecordType type)
    {
        List<(string Key, string Label)> targets = [];
        In(language, () =>
        {
            targets.AddRange(CrmImportTargets.For(type, []).Select(t => (t.Key, t.Label)));
            return string.Empty;
        });
        return targets;
    }
}
