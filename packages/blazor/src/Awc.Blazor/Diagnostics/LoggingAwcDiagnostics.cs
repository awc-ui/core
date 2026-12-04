using System.Collections;
using System.Collections.Concurrent;
using System.Globalization;
using System.Text;
using Microsoft.Extensions.Logging;

namespace Awc.Blazor.Internal.Diagnostics;

/// <summary>
/// Logs each diagnostic under <c>Awc.Blazor.&lt;Area&gt;</c> with its ID as the EventId. In Development,
/// a descriptor with <see cref="AwcDiagnosticDescriptor.ThrowsInDevelopment"/> is thrown as an
/// <see cref="InvalidOperationException"/> carrying the formatted message, and is not logged.
/// </summary>
internal sealed class LoggingAwcDiagnostics(ILoggerFactory loggerFactory, IAwcEnvironment environment) : IAwcDiagnostics
{
    private readonly ConcurrentDictionary<string, ILogger> _loggers = new(StringComparer.Ordinal);

    public void Report(AwcDiagnosticDescriptor descriptor, params object[] args)
    {
        ArgumentNullException.ThrowIfNull(descriptor);
        ArgumentNullException.ThrowIfNull(args);
        if (args.Length != descriptor.Args.Count)
        {
            throw new ArgumentException(
                $"{descriptor.Id} takes {descriptor.Args.Count} argument(s) but {args.Length} were supplied.",
                nameof(args));
        }

        for (var i = 0; i < args.Length; i++)
        {
            var isCount = descriptor.Args[i].Kind == "count";
            if (isCount ? args[i] is not int : args[i] is not string)
            {
                throw new ArgumentException(
                    $"{descriptor.Id} argument '{descriptor.Args[i].Name}' must be {(isCount ? "an int" : "a non-null string")}.",
                    nameof(args));
            }
        }

        if (descriptor.ThrowsInDevelopment && environment.IsDevelopment)
        {
            throw new InvalidOperationException(new State(descriptor, args).ToString());
        }

        var logger = _loggers.GetOrAdd(descriptor.Category, static (category, factory) => factory.CreateLogger(category), loggerFactory);
        if (!logger.IsEnabled(descriptor.Level))
        {
            return;
        }

        logger.Log(descriptor.Level, descriptor.EventId, new State(descriptor, args), null, static (state, _) => state.ToString());
    }

    private static string Text(object? value) => value switch
    {
        string text => text,
        int number => number.ToString(CultureInfo.InvariantCulture),
        _ => string.Empty,
    };

    // Structured state: {OriginalFormat} plus one entry per declared argument.
    private sealed class State : IReadOnlyList<KeyValuePair<string, object?>>
    {
        private readonly KeyValuePair<string, object?>[] _items;
        private readonly string _template;

        public State(AwcDiagnosticDescriptor descriptor, object[] args)
        {
            _template = descriptor.Message;
            _items = new KeyValuePair<string, object?>[args.Length + 1];
            for (var i = 0; i < args.Length; i++)
            {
                _items[i] = new(descriptor.Args[i].Name, args[i]);
            }

            _items[^1] = new("{OriginalFormat}", _template);
        }

        public int Count => _items.Length;

        public KeyValuePair<string, object?> this[int index] => _items[index];

        public IEnumerator<KeyValuePair<string, object?>> GetEnumerator() => ((IEnumerable<KeyValuePair<string, object?>>)_items).GetEnumerator();

        IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();

        // Single pass, so a value that looks like a placeholder is never substituted again.
        public override string ToString()
        {
            var builder = new StringBuilder(_template.Length + 32);
            var index = 0;
            while (index < _template.Length)
            {
                var open = _template.IndexOf('{', index);
                var close = open < 0 ? -1 : _template.IndexOf('}', open);
                if (close < 0)
                {
                    builder.Append(_template, index, _template.Length - index);
                    break;
                }

                builder.Append(_template, index, open - index);
                var name = _template.AsSpan(open + 1, close - open - 1);
                var replaced = false;
                for (var i = 0; i < _items.Length - 1; i++)
                {
                    if (name.SequenceEqual(_items[i].Key))
                    {
                        builder.Append(Text(_items[i].Value));
                        replaced = true;
                        break;
                    }
                }

                if (!replaced)
                {
                    builder.Append(_template, open, close - open + 1);
                }

                index = close + 1;
            }

            return builder.ToString();
        }
    }
}
