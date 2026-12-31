namespace AiNative.Application.Common;

/// <summary>
/// The product name the backend shows to people, models and MCP peers. A rename changes it here;
/// the code prefix, the token issuer and the app identifiers are neutral and stay as they are.
/// </summary>
public static class PlatformInfo
{
    public const string Name = "Orochi";

    /// <summary>Machine-readable form of <see cref="Name"/>, sent as the MCP implementation name.</summary>
    public const string Id = "orochi";
}
