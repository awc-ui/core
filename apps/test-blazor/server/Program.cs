using System.Diagnostics.Metrics;
using Awc.Blazor.Prerendering;
using Awc.Blazor.Prototype;
using Awc.Blazor.Prototype.Client.Identity;
using Awc.Blazor.Prototype.Components;
using Microsoft.AspNetCore.DataProtection;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddAwcBlazor(options =>
{
    options.IdentityRestoreCeiling = TimeSpan.FromSeconds(5);
    if (builder.Configuration.GetValue<int?>("ProbeInteropAbandonmentMs") is int milliseconds)
    {
        options.AbandonmentCeiling = TimeSpan.FromMilliseconds(milliseconds);
    }
});
builder.Services.AddHttpContextAccessor();
var browserOnlyPrerenderer = builder.Services.Single(descriptor => descriptor.ServiceType == typeof(IAwcPrerenderer));
builder.Services.AddKeyedScoped(typeof(IAwcPrerenderer), MdTextFieldLabPrerenderer.BrowserOnlyKey,
    browserOnlyPrerenderer.ImplementationType!);
builder.Services.AddAwcBlazorSsr(options => options.NodePath = builder.Configuration["AwcSsrNodePath"]);
var ssrPrerenderer = builder.Services.Single(descriptor =>
    descriptor.ServiceType == typeof(IAwcPrerenderer) && !descriptor.IsKeyedService);
builder.Services.Remove(ssrPrerenderer);
builder.Services.AddKeyedScoped(typeof(IAwcPrerenderer), MdTextFieldLabPrerenderer.SsrKey,
    ssrPrerenderer.ImplementationType!);
builder.Services.AddScoped<MdTextFieldLabPrerenderer>();
// The hosted supervisor resolves the actual provider in a scope outside any lab request.
builder.Services.AddScoped<IAwcPrerenderer>(services =>
    services.GetRequiredService<IHttpContextAccessor>().HttpContext is not { } context
        || context.Request.Path.StartsWithSegments("/playground")
        ? services.GetRequiredKeyedService<IAwcPrerenderer>(MdTextFieldLabPrerenderer.SsrKey)
        : services.GetRequiredService<MdTextFieldLabPrerenderer>());
var identityLogs = new IdentityLogProvider();
builder.Services.AddSingleton(identityLogs);
builder.Logging.AddProvider(identityLogs);
builder.Logging.AddFilter("Awc.Blazor", Microsoft.Extensions.Logging.LogLevel.Debug);
builder.Services.AddDataProtection()
    .SetApplicationName("Awc.Blazor.Prototype")
    .PersistKeysToFileSystem(new DirectoryInfo(Path.Combine(Path.GetTempPath(), "awc-blazor-prototype-keys")));
builder.Services.AddRazorComponents()
    .AddInteractiveServerComponents(options =>
    {
        if (builder.Configuration.GetValue<int?>("ProbeCircuitRetentionMs") is > 0 and var retention)
        {
            options.DisconnectedCircuitRetentionPeriod = TimeSpan.FromMilliseconds(retention);
            options.PersistedCircuitInMemoryRetentionPeriod = TimeSpan.FromMilliseconds(1);
        }
    })
    .AddInteractiveWebAssemblyComponents();
var app = builder.Build();
if (app.Configuration.GetValue<bool>("BenchmarkInteropReferences"))
{
    var references = new MeterListener();
    var active = 0;
    references.InstrumentPublished = (instrument, listener) =>
    {
        if (instrument.Meter.Name == "Awc.Blazor.Interop" && instrument.Name == "awc.blazor.interop.references.active")
        {
            listener.EnableMeasurementEvents(instrument);
        }
    };
    references.SetMeasurementEventCallback<int>((_, value, _, _) => Volatile.Write(ref active, value));
    references.Start();
    app.MapGet("/benchmark/interop-references", (bool? collect) =>
    {
        var collectManagedHeap = collect == true &&
            app.Configuration.GetValue<bool>("BenchmarkCollectManagedHeap");
        if (collectManagedHeap)
            GC.Collect(GC.MaxGeneration, GCCollectionMode.Forced, blocking: true, compacting: true);

        references.RecordObservableInstruments();
        var collection = GC.GetGCMemoryInfo();
        return Results.Json(new
        {
            active = Volatile.Read(ref active),
            estimatedManagedBytes = GC.GetTotalMemory(forceFullCollection: false),
            collectedManagedHeap = collectManagedHeap,
            fullCollectionCount = GC.CollectionCount(GC.MaxGeneration),
            managedHeapBytesAfterLastCollection = collection.Index > 0 ? (long?)collection.HeapSizeBytes : null,
            managedCommittedBytes = collection.Index > 0 ? (long?)collection.TotalCommittedBytes : null,
            managedFragmentedBytes = collection.Index > 0 ? (long?)collection.FragmentedBytes : null,
            managedTotalAllocatedBytes = GC.GetTotalAllocatedBytes(),
            processWorkingSetBytes = Environment.WorkingSet,
        });
    });
    app.Lifetime.ApplicationStopped.Register(references.Dispose);
}
if (app.Environment.IsDevelopment()) app.UseWebAssemblyDebugging();
app.Use(Awc.Blazor.Prototype.Components.Playground.PlaygroundFramePolicy.AllowValidatedParent);
app.UseAntiforgery();
app.MapStaticAssets();

app.MapGet("/health", () => Results.Json(new { status = "ok", prototype = "awc-blazor", framework = "net10.0" }));
app.MapGet("/playground/manifest", () => Results.Json(new
{
    schema = 1,
    version = Awc.Blazor.Prototype.Components.Playground.PlaygroundCatalog.Version,
    components = Awc.Blazor.Prototype.Components.Playground.PlaygroundCatalog.Components,
    unsupported = Awc.Blazor.Prototype.Components.Playground.PlaygroundCatalog.Unsupported,
}));
app.MapRazorComponents<App>()
    .AddInteractiveServerRenderMode()
    .AddInteractiveWebAssemblyRenderMode()
    .AddAdditionalAssemblies(typeof(Awc.Blazor.Prototype.Client._Imports).Assembly);
app.Run();
