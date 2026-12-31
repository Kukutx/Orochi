using System.ComponentModel;

namespace AiNative.Domain.Localization;

/// <summary>
/// What an input field means, by the key of its text: people read it in the workflow editor, models in the input schema.
/// </summary>
[AttributeUsage(AttributeTargets.Property | AttributeTargets.Parameter)]
public sealed class ExplainedAttribute(string key) : DescriptionAttribute
{
    public override string Description => L(key);
}
