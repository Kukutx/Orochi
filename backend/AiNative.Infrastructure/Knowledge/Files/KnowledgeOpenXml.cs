using AiNative.Application.Knowledge;
using AiNative.Infrastructure.Files;
using DocumentFormat.OpenXml.Packaging;

namespace AiNative.Infrastructure.Knowledge.Files;

internal static class KnowledgeOpenXml
{
    public static T Open<T>(Func<T> open, string format)
        where T : OpenXmlPackage
        => OpenXmlFiles.Open(open, () => new KnowledgeFileException("knowledge.file_unreadable", L("files.cannotOpen", ("format", format))));
}
