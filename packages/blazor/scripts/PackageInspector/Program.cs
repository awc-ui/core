using System.Reflection;
using System.Reflection.Metadata;
using System.Reflection.PortableExecutable;
using System.Runtime.CompilerServices;
using System.Text.Json;

// The inspector's own assembly is the canary: it declares a forbidden friend and
// a forbidden type namespace, so the content check can prove the rules see them.
[assembly: InternalsVisibleTo("Awc.Blazor.PackageInspector.Canary")]

namespace Awc.Blazor.Testing.Canary
{
    internal sealed class SeamCanary
    {
    }
}

namespace Awc.Blazor.PackageInspector
{
    internal static class Program
    {
        // Usage: PackageInspector --self | PackageInspector <dll>...
        private static int Main(string[] args)
        {
            if (args.Length == 0)
            {
                Console.Error.WriteLine("usage: PackageInspector --self | <assembly.dll or symbols.pdb>...");
                return 2;
            }

            var paths = args is ["--self"] ? [typeof(Program).Assembly.Location] : args;
            var results = new List<object>();
            foreach (var path in paths)
            {
                try
                {
                    results.Add(Path.GetExtension(path) == ".pdb" ? InspectSymbols(path) : Inspect(path));
                }
                catch (Exception exception) when (exception is BadImageFormatException or IOException or InvalidOperationException or JsonException)
                {
                    results.Add(new { path, error = exception.Message });
                }
            }

            Console.Out.WriteLine(JsonSerializer.Serialize(results));
            return 0;
        }

        private static object InspectSymbols(string path)
        {
            using var stream = File.OpenRead(path);
            using var provider = MetadataReaderProvider.FromPortablePdbStream(stream);
            var reader = provider.GetMetadataReader();
            var sourceLinkKind = new Guid("CC110556-A091-4D38-9FEC-25AB9A351A6A");
            var embeddedSourceKind = new Guid("0E8A571B-6926-466E-B4AD-8AB04611F5FE");
            JsonElement? sourceLink = null;
            foreach (var handle in reader.CustomDebugInformation)
            {
                var info = reader.GetCustomDebugInformation(handle);
                if (info.Parent.Kind != HandleKind.ModuleDefinition || reader.GetGuid(info.Kind) != sourceLinkKind)
                {
                    continue;
                }

                if (sourceLink is not null)
                {
                    throw new BadImageFormatException("Multiple SourceLink records.");
                }

                using var map = JsonDocument.Parse(reader.GetBlobBytes(info.Value), new JsonDocumentOptions
                {
                    AllowTrailingCommas = true,
                });
                if (map.RootElement.ValueKind != JsonValueKind.Object)
                {
                    throw new BadImageFormatException("Malformed SourceLink record.");
                }

                var roots = map.RootElement.EnumerateObject().Where(property => property.NameEquals("documents")).ToArray();
                if (roots.Length != 1 || roots[0].Value.ValueKind != JsonValueKind.Object)
                {
                    throw new BadImageFormatException("Expected one SourceLink document map.");
                }

                // Reject duplicate keys before the inspector's JSON output reaches a parser
                // that would otherwise silently keep only the last value.
                var paths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                if (roots[0].Value.EnumerateObject().Any(property => !paths.Add(property.Name)))
                {
                    throw new BadImageFormatException("Duplicate SourceLink document patterns.");
                }

                sourceLink = map.RootElement.Clone();
            }

            var documents = reader.Documents.Select(handle => new
            {
                name = reader.GetString(reader.GetDocument(handle).Name),
                embedded = reader.GetCustomDebugInformation(handle).Any(debug =>
                    reader.GetGuid(reader.GetCustomDebugInformation(debug).Kind) == embeddedSourceKind),
            }).ToArray();
            return new { path, sourceLink, documents };
        }

        private static object Inspect(string path)
        {
            using var stream = File.OpenRead(path);
            using var pe = new PEReader(stream);
            var reader = pe.GetMetadataReader();
            var definition = reader.GetAssemblyDefinition();

            var friends = new SortedSet<string>(StringComparer.Ordinal);
            foreach (var handle in definition.GetCustomAttributes())
            {
                var attribute = reader.GetCustomAttribute(handle);
                if (AttributeTypeName(reader, attribute) != typeof(InternalsVisibleToAttribute).FullName) continue;
                var blob = reader.GetBlobReader(attribute.Value);
                if (blob.ReadUInt16() != 1) continue;
                var value = blob.ReadSerializedString();
                if (value is null) continue;
                var comma = value.IndexOf(',');
                friends.Add((comma < 0 ? value : value[..comma]).Trim());
            }

            var references = reader.AssemblyReferences
                .Select(handle => reader.GetString(reader.GetAssemblyReference(handle).Name))
                .Distinct(StringComparer.Ordinal)
                .Order(StringComparer.Ordinal)
                .ToArray();

            var namespaces = new SortedSet<string>(StringComparer.Ordinal);
            var publicTypes = new SortedSet<string>(StringComparer.Ordinal);
            var publicComponents = new SortedSet<string>(StringComparer.Ordinal);
            var experimentalDiagnostics = new SortedDictionary<string, string?[]>(StringComparer.Ordinal);
            foreach (var handle in reader.TypeDefinitions)
            {
                var type = reader.GetTypeDefinition(handle);
                if (!type.GetDeclaringType().IsNil) continue;
                var typeNamespace = reader.GetString(type.Namespace);
                namespaces.Add(typeNamespace);
                if ((type.Attributes & TypeAttributes.VisibilityMask) == TypeAttributes.Public)
                {
                    var fullName = typeNamespace + "." + reader.GetString(type.Name);
                    publicTypes.Add(fullName);
                    if ((type.Attributes & TypeAttributes.Abstract) == 0 && IsComponent(reader, type.BaseType))
                    {
                        publicComponents.Add(fullName);
                        var diagnostics = type.GetCustomAttributes()
                            .Select(reader.GetCustomAttribute)
                            .Where(attribute => IsExperimentalAttribute(reader, attribute))
                            .Select(attribute => ReadExperimentalDiagnostic(reader, attribute))
                            .ToArray();
                        if (diagnostics.Length > 0) experimentalDiagnostics.Add(fullName, diagnostics);
                    }
                }
            }

            return new
            {
                path,
                name = reader.GetString(definition.Name),
                friends = friends.ToArray(),
                references,
                namespaces = namespaces.ToArray(),
                publicTypes = publicTypes.ToArray(),
                publicComponents = publicComponents.ToArray(),
                experimentalDiagnostics,
            };
        }

        private static bool IsExperimentalAttribute(MetadataReader reader, CustomAttribute attribute)
        {
            if (attribute.Constructor.Kind != HandleKind.MemberReference ||
                AttributeTypeName(reader, attribute) != typeof(System.Diagnostics.CodeAnalysis.ExperimentalAttribute).FullName)
            {
                return false;
            }

            var member = reader.GetMemberReference((MemberReferenceHandle)attribute.Constructor);
            if (member.Parent.Kind != HandleKind.TypeReference) return false;
            var scope = reader.GetTypeReference((TypeReferenceHandle)member.Parent).ResolutionScope;
            return scope.Kind == HandleKind.AssemblyReference &&
                reader.StringComparer.Equals(reader.GetAssemblyReference((AssemblyReferenceHandle)scope).Name, "System.Runtime");
        }

        private static string? ReadExperimentalDiagnostic(MetadataReader reader, CustomAttribute attribute)
        {
            var blob = reader.GetBlobReader(attribute.Value);
            if (blob.ReadUInt16() != 1) throw new BadImageFormatException("Malformed ExperimentalAttribute.");
            var diagnostic = blob.ReadSerializedString();
            _ = blob.ReadUInt16(); // Named argument count, following the diagnostic ID.
            return diagnostic;
        }

        private static bool IsComponent(MetadataReader reader, EntityHandle baseType)
        {
            // A generic base such as MdInputBase<string> is a TypeSpecification,
            // whose signature begins with the original generic type handle.
            var seen = new HashSet<EntityHandle>();
            while (!baseType.IsNil && seen.Add(baseType))
            {
                switch (baseType.Kind)
                {
                    case HandleKind.TypeSpecification:
                        var signature = reader.GetBlobReader(reader.GetTypeSpecification((TypeSpecificationHandle)baseType).Signature);
                        if (signature.ReadSignatureTypeCode() != SignatureTypeCode.GenericTypeInstance ||
                            signature.ReadSignatureTypeCode() != SignatureTypeCode.TypeHandle)
                        {
                            return false;
                        }

                        baseType = signature.ReadTypeHandle();
                        break;
                    case HandleKind.TypeDefinition:
                        baseType = reader.GetTypeDefinition((TypeDefinitionHandle)baseType).BaseType;
                        break;
                    case HandleKind.TypeReference:
                        var reference = reader.GetTypeReference((TypeReferenceHandle)baseType);
                        return (reader.GetString(reference.Namespace), reader.GetString(reference.Name)) is
                            ("Microsoft.AspNetCore.Components", "ComponentBase") or
                            ("Microsoft.AspNetCore.Components.Forms", "InputBase`1");
                    default:
                        return false;
                }
            }

            return false;
        }

        private static string? AttributeTypeName(MetadataReader reader, CustomAttribute attribute)
        {
            EntityHandle parent = attribute.Constructor.Kind switch
            {
                HandleKind.MemberReference => reader.GetMemberReference((MemberReferenceHandle)attribute.Constructor).Parent,
                HandleKind.MethodDefinition => reader.GetMethodDefinition((MethodDefinitionHandle)attribute.Constructor).GetDeclaringType(),
                _ => default,
            };
            if (parent.Kind == HandleKind.TypeReference)
            {
                var type = reader.GetTypeReference((TypeReferenceHandle)parent);
                return $"{reader.GetString(type.Namespace)}.{reader.GetString(type.Name)}";
            }

            if (parent.Kind == HandleKind.TypeDefinition)
            {
                var type = reader.GetTypeDefinition((TypeDefinitionHandle)parent);
                return $"{reader.GetString(type.Namespace)}.{reader.GetString(type.Name)}";
            }

            return null;
        }
    }
}
