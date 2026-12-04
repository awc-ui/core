using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.AspNetCore.Components.RenderTree;

namespace Awc.Blazor.Internal.Components;

/// <summary>Collects registration-only children belonging to one parent on its renderer dispatcher.</summary>
internal class OrderedChildCollector<T>(Action? collectionChanged = null) where T : class
{
    private readonly Dictionary<object, T> _registrations = new(ReferenceEqualityComparer.Instance);
    private readonly List<object> _ordered = [];
    private RenderPass? _currentPass;
    private bool _changed;
    private int _incompleteRegistrations;

    internal RenderFragment RenderChildren<TChild>(RenderFragment? childContent, Func<TChild, object> readOwner, Action? passCompleted = null, bool directOnly = false, IReadOnlySet<Type>? directTypes = null) where TChild : IComponent => builder =>
    {
        var pass = BeginPass(passCompleted);
        builder.OpenComponent<CascadingValue<RenderPass>>(0);
        builder.AddComponentParameter(1, nameof(CascadingValue<RenderPass>.Value), pass);
        builder.AddComponentParameter(2, nameof(CascadingValue<RenderPass>.ChildContent), (RenderFragment)(children =>
        {
            children.AddContent(0, childContent);
            children.OpenComponent<EndPass>(1);
            children.AddComponentParameter(2, nameof(EndPass.Pass), pass);
            children.CloseComponent();
            pass.ReadDeclaredOrder = CaptureDeclaredOrder(children, readOwner, directOnly, directTypes);
        }));
        builder.CloseComponent();
    };

#pragma warning disable BL0006 // Read the authored fragment's frames without altering its render tree.
    private static Func<object[]?> CaptureDeclaredOrder<TChild>(RenderTreeBuilder builder, Func<TChild, object> readOwner, bool directOnly, IReadOnlySet<Type>? directTypes) where TChild : IComponent
    {
        // At the end marker the diff has populated retained and new component instances on these frames.
        // Render callbacks can run in a different order, particularly when a conditional option is inserted.
        var frames = builder.GetFrames();
        bool IsChild(Type type) => directTypes?.Contains(type) ?? typeof(TChild).IsAssignableFrom(type);
        if (directOnly || directTypes is not null)
        {
            foreach (var frame in frames.Array.AsSpan(0, frames.Count))
            {
                var valid = frame.FrameType switch
                {
                    RenderTreeFrameType.Region or RenderTreeFrameType.Attribute or RenderTreeFrameType.ComponentReferenceCapture => true,
                    RenderTreeFrameType.Component => IsChild(frame.ComponentType) || frame.ComponentType == typeof(EndPass),
                    RenderTreeFrameType.Text => string.IsNullOrWhiteSpace(frame.TextContent),
                    RenderTreeFrameType.Markup => string.IsNullOrWhiteSpace(frame.MarkupContent),
                    _ => false,
                };
                if (!valid)
                    throw new InvalidOperationException(directTypes is null
                        ? $"Only direct {typeof(TChild).Name} declarations are supported."
                        : $"Only direct {string.Join(", ", directTypes.Select(type => type.Name))} declarations are supported.");
            }
        }
        return () =>
        {
            var order = new List<object>();
            for (var index = 0; index < frames.Count; index++)
            {
                var frame = frames.Array[index];
                if (frame.FrameType != RenderTreeFrameType.Component || !IsChild(frame.ComponentType))
                {
                    continue;
                }

                if (frame.Component is not TChild child)
                {
                    return null;
                }

                order.Add(readOwner(child));
            }

            return order.ToArray();
        };
    }
#pragma warning restore BL0006

    internal IReadOnlyList<T> DeclaredChildren => _ordered.Select(owner => _registrations[owner]).ToArray();

    internal RenderPass BeginPass(Action? passCompleted = null) => _currentPass = new(this, passCompleted);

    internal int TakeIncompleteRegistrations()
    {
        var count = _incompleteRegistrations;
        _incompleteRegistrations = 0;
        return count;
    }

    private void Register(RenderPass pass, object owner, T option)
    {
        if (!ReferenceEquals(pass, _currentPass))
        {
            return;
        }

        if (!_registrations.TryGetValue(owner, out var previous))
        {
            _ordered.Add(owner);
            if (pass.Closed)
            {
                _incompleteRegistrations++;
            }
            else
            {
                pass.Added.Add(owner);
            }
        }

        if (!pass.Closed && pass.Seen.Add(owner))
        {
            pass.Order.Add(owner);
        }

        if (previous != option)
        {
            _registrations[owner] = option;
            Changed();
        }
    }

    internal void Unregister(object owner)
    {
        if (_registrations.Remove(owner))
        {
            _ordered.RemoveAt(_ordered.FindIndex(candidate => ReferenceEquals(candidate, owner)));
            Changed();
        }
    }

    private void Close(RenderPass pass)
    {
        if (pass.Closed || !ReferenceEquals(pass, _currentPass))
        {
            return;
        }

        pass.Closed = true;
        var readDeclaredOrder = pass.ReadDeclaredOrder;
        pass.ReadDeclaredOrder = null;
        var order = pass.Order.Where(_registrations.ContainsKey).ToArray();
        if (order.Length == _registrations.Count)
        {
            if (readDeclaredOrder?.Invoke() is { } declared && declared.Length == order.Length &&
                declared.All(owner => pass.Seen.Contains(owner) && _registrations.ContainsKey(owner)))
            {
                order = declared;
            }

            if (!_ordered.SequenceEqual(order, ReferenceEqualityComparer.Instance))
            {
                _ordered.Clear();
                _ordered.AddRange(order);
                _changed = true;
            }
        }
        else
        {
            _incompleteRegistrations += pass.Added.Count(_registrations.ContainsKey);
        }

        pass.Seen.Clear();
        pass.Order.Clear();
        pass.Added.Clear();
        pass.OnCompleted?.Invoke();
        Notify();
    }

    private void Changed()
    {
        _changed = true;
        if (_currentPass is null or { Closed: true })
        {
            Notify();
        }
    }

    private void Notify()
    {
        if (_changed)
        {
            _changed = false;
            collectionChanged?.Invoke();
        }
    }

    internal sealed class RenderPass(OrderedChildCollector<T> collector, Action? onCompleted)
    {
        internal OrderedChildCollector<T> Collector { get; } = collector;
        internal Action? OnCompleted { get; } = onCompleted;
        internal HashSet<object> Seen { get; } = new(ReferenceEqualityComparer.Instance);
        internal List<object> Order { get; } = [];
        internal List<object> Added { get; } = [];
        internal bool Closed { get; set; }
        internal Func<object[]?>? ReadDeclaredOrder { get; set; }

        internal void Register(object owner, T option) => Collector.Register(this, owner, option);

        internal void Complete() => Collector.Close(this);
    }

    private sealed class EndPass : ComponentBase
    {
        [Parameter, EditorRequired] public RenderPass Pass { get; set; } = default!;

        protected override void BuildRenderTree(RenderTreeBuilder builder) => Pass.Complete();
    }
}
