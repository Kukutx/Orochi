using System.Globalization;
using System.Runtime.CompilerServices;

namespace AiNative.IntegrationTests;

/// <summary>
/// The tests read the Chinese texts wherever nobody chose a language, whatever the language of the machine.
/// </summary>
internal static class TestLanguage
{
    [ModuleInitializer]
    internal static void UseChinese() => CultureInfo.DefaultThreadCurrentUICulture = CultureInfo.GetCultureInfo("zh-CN");
}
