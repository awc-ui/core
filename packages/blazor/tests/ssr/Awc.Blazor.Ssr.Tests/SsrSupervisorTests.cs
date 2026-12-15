using System.Diagnostics;
using System.Diagnostics.Metrics;
using System.Reflection;
using System.Text.Json;
using Awc.Blazor.Prerendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Awc.Blazor.Ssr.Tests;

public sealed class SsrSupervisorTests
{
    [Fact]
    public async Task CatalogUsesPackagedWorkerAndRejectsUnboundedOrUntypedSnapshots()
    {
        using var host = BuildHost(Environment.GetEnvironmentVariable("AWC_SSR_TEST_NODE"));
        var cancellation = TestContext.Current.CancellationToken;
        using var ceiling = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        ceiling.CancelAfter(TimeSpan.FromSeconds(12));
        await host.StartAsync(cancellation);
        try
        {
            using var scope = host.Services.CreateScope();
            var port = scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
            await WaitForWorker(port, ceiling.Token);
            static AwcPrerenderRequest Catalog(string json)
            {
                using var document = JsonDocument.Parse(json);
                return (AwcPrerenderRequest)typeof(AwcCatalogPrerenderRequest)
                    .GetConstructor(BindingFlags.Instance | BindingFlags.NonPublic, null,
                        [typeof(string), typeof(JsonElement)], null)!
                    .Invoke(["awc-card", document.RootElement]);
            }
            var request = Catalog("""
                {"presentation":{"properties":{"variant":"outlined"},"slots":{"":"Catalog <content>"}},"value":null,"children":[]}
                """);
            var result = await port.RenderAsync(request, ceiling.Token);
            Assert.Equal(AwcPrerenderResultKind.Host, result.Kind);
            Assert.Contains("<template shadowrootmode=\"open\"", result.Html);
            Assert.Contains("data-awc-card-content", result.Html);
            Assert.Contains("data-awc-catalog-props", result.Html);
            Assert.Contains("Catalog &lt;content&gt;", result.Html);

            var invalid = await port.RenderAsync(Catalog("""
                {"presentation":{"properties":{"innerHTML":"<script>"}},"value":null,"children":[]}
                """), ceiling.Token);
            Assert.Equal(AwcPrerenderResultKind.Placeholder, invalid.Kind);
            Assert.DoesNotContain("shadowrootmode", invalid.Html);
            Assert.DoesNotContain("<script>", invalid.Html);

            var oversized = Catalog(JsonSerializer.Serialize(new
            {
                presentation = new { slots = new Dictionary<string, string> { [""] = new string('x', 8193) } },
                value = (string?)null, children = Array.Empty<object>(),
            }));
            var bounded = await port.RenderAsync(oversized, ceiling.Token);
            Assert.Equal(AwcPrerenderResultKind.Placeholder, bounded.Kind);
            Assert.DoesNotContain("shadowrootmode", bounded.Html);
            using var aborted = new CancellationTokenSource();
            aborted.Cancel();
            Assert.Equal(AwcPrerenderResultKind.Placeholder, (await port.RenderAsync(request, aborted.Token)).Kind);
            Assert.Equal(AwcPrerenderResultKind.Host, (await port.RenderAsync(request, ceiling.Token)).Kind);
        }
        finally { await host.StopAsync(cancellation); }
    }

    [Fact]
    public async Task BrowserOnlyPortWithSsrOptionsReportsInactiveProvider()
    {
        var builder = Host.CreateApplicationBuilder();
        using var logs = new InactiveProviderLog();
        builder.Logging.AddProvider(logs);
        builder.Services.AddAwcBlazorSsr(options => options.QueueCapacity = 2);
        builder.Services.RemoveAll<IAwcPrerenderer>();
        builder.Services.AddAwcBlazor();

        using var host = builder.Build();
        var cancellation = TestContext.Current.CancellationToken;
        await host.StartAsync(cancellation);
        try
        {
            await logs.Seen.Task.WaitAsync(TimeSpan.FromSeconds(5), cancellation);
            using var scope = host.Services.CreateScope();
            var port = scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
            var result = await port.RenderAsync(new MdTextFieldPrerenderRequest(), cancellation);
            Assert.Equal(AwcPrerenderResultKind.Placeholder, result.Kind);
        }
        finally
        {
            await host.StopAsync(cancellation);
        }
    }

    [Fact]
    public async Task MissingNodeDegradesToBrowserMarkup()
    {
        using var host = BuildHost(Path.Combine(Path.GetTempPath(), Guid.NewGuid().ToString("N"), "node"));
        await host.StartAsync(TestContext.Current.CancellationToken);
        try
        {
            using var scope = host.Services.CreateScope();
            var port = scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
            var result = await port.RenderAsync(new MdTextFieldPrerenderRequest { Label = "Degraded <field>" }, TestContext.Current.CancellationToken);
            Assert.Equal(AwcPrerenderResultKind.Placeholder, result.Kind);
            Assert.Contains("Degraded &lt;field&gt;", result.Html);
        }
        finally
        {
            await host.StopAsync(TestContext.Current.CancellationToken);
        }
    }

    [Fact]
    public async Task ExplicitProviderRendersOneTextFieldThroughThePackagedWorker()
    {
        using var host = BuildHost(Environment.GetEnvironmentVariable("AWC_SSR_TEST_NODE"));
        await host.StartAsync(TestContext.Current.CancellationToken);
        try
        {
            using var scope = host.Services.CreateScope();
            var port = scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
            var request = new MdTextFieldPrerenderRequest { Label = "Display <name>", Value = "Ada & Lin" };
            using var ceiling = CancellationTokenSource.CreateLinkedTokenSource(TestContext.Current.CancellationToken);
            ceiling.CancelAfter(TimeSpan.FromSeconds(12));
            AwcPrerenderResult result;
            do
            {
                result = await port.RenderAsync(request, ceiling.Token);
                if (result.Kind == AwcPrerenderResultKind.Host)
                    break;
                await Task.Delay(50, ceiling.Token);
            }
            while (!ceiling.IsCancellationRequested);

            Assert.Equal(AwcPrerenderResultKind.Host, result.Kind);
            Assert.Contains("<template shadowrootmode=\"open\"", result.Html);
            Assert.Contains("Display &lt;name&gt;", result.Html);
            Assert.Contains("Ada &amp; Lin", result.Html);

            var unsupported = await port.RenderAsync(request with { Type = "password", Value = "private example" }, ceiling.Token);
            Assert.Equal(AwcPrerenderResultKind.Placeholder, unsupported.Kind);
            Assert.DoesNotContain("private example", unsupported.Html);

            var oversized = await port.RenderAsync(request with { Value = new string('x', 8193) }, ceiling.Token);
            Assert.Equal(AwcPrerenderResultKind.Placeholder, oversized.Kind);

            var next = await port.RenderAsync(request with { Value = "Independent" }, ceiling.Token);
            Assert.Equal(AwcPrerenderResultKind.Host, next.Kind);
            Assert.DoesNotContain("Ada", next.Html);
        }
        finally
        {
            await host.StopAsync(TestContext.Current.CancellationToken);
        }
    }

    [Fact]
    public async Task CheckboxTypedSnapshotUsesTheWorkerAndLeavesTogglingPending()
    {
        using var host = BuildHost(Environment.GetEnvironmentVariable("AWC_SSR_TEST_NODE"));
        var cancellation = TestContext.Current.CancellationToken;
        using var ceiling = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        ceiling.CancelAfter(TimeSpan.FromSeconds(12));
        await host.StartAsync(cancellation);
        try
        {
            using var scope = host.Services.CreateScope();
            var port = scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
            await WaitForWorker(port, ceiling.Token);
            var request = new MdCheckboxPrerenderRequest
            {
                Value = true, Indeterminate = true, Label = "Send <updates>", SubmissionValue = "opt-in & agree",
            };
            var result = await port.RenderAsync(request, ceiling.Token);
            Assert.Equal(AwcPrerenderResultKind.Host, result.Kind);
            Assert.Contains("<template shadowrootmode=\"open\"", result.Html);
            Assert.Contains("value=\"opt-in &amp; agree\"", result.Html);
            Assert.Contains("data-awc-browser-pending", result.Html);
            Assert.Contains("data-awc-placeholder-mark=\"mixed\"", result.Html);
            Assert.Contains("data-awc-checkbox-label", result.Html);
            Assert.Contains("Send &lt;updates&gt;", result.Html);
            Assert.DoesNotContain("role=\"checkbox\"", result.Html);

            var unsupported = await port.RenderAsync(request with { Disabled = true }, ceiling.Token);
            Assert.Equal(AwcPrerenderResultKind.Placeholder, unsupported.Kind);
            Assert.DoesNotContain("shadowrootmode", unsupported.Html);
        }
        finally
        {
            await host.StopAsync(cancellation);
        }
    }

    [Fact]
    public async Task SelectUsesTheWorkerForBoundedDirectKeyedOptions()
    {
        using var host = BuildHost(Environment.GetEnvironmentVariable("AWC_SSR_TEST_NODE"));
        var cancellation = TestContext.Current.CancellationToken;
        using var ceiling = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        ceiling.CancelAfter(TimeSpan.FromSeconds(12));
        await host.StartAsync(cancellation);
        try
        {
            using var scope = host.Services.CreateScope();
            var port = scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
            await WaitForWorker(port, ceiling.Token);
            var first = new MdSelectOptionPrerenderRequest { Value = "b", Label = "Beta <region>", Disabled = true };
            var request = new MdSelectPrerenderRequest
            {
                Value = "b", Label = "Region", Placeholder = "Choose one",
                Children = [new("key\r&<", first), new("second", new MdSelectOptionPrerenderRequest { Value = "a", Label = "Alpha" })],
            };
            var result = await port.RenderAsync(request, ceiling.Token);
            Assert.Equal(AwcPrerenderResultKind.Host, result.Kind);
            Assert.Contains("<template shadowrootmode=\"open\"", result.Html);
            Assert.Contains("data-awc-browser-pending", result.Html);
            Assert.Matches("data-awc-placeholder-value(?:=\"\")?>Beta &lt;region&gt;", result.Html);
            Assert.Contains("<awc-select-option data-awc-child-key=\"key&#13;&amp;&lt;\" value=\"b\" label=\"Beta &lt;region&gt;\" disabled=\"\">", result.Html);
            Assert.Contains("<awc-select-option data-awc-child-key=\"second\" value=\"a\"", result.Html);
            Assert.DoesNotContain(" options=", result.Html);

            var tooMany = Enumerable.Range(0, 101).Select(index => new AwcPrerenderChild($"key-{index}", first)).ToArray();
            var tooLarge = Enumerable.Range(0, 9).Select(index => new AwcPrerenderChild($"key-{index}",
                first with { Label = new string('東', 450) })).ToArray();
            foreach (var unsupported in new[]
            {
                request with { Children = tooMany },
                request with { Children = tooLarge },
                request with { Children = [new("duplicate", first), new("duplicate", first)] },
                request with { Children = [new("wrong-kind", new MdTextFieldPrerenderRequest())] },
                request with { Open = true },
            })
            {
                var fallback = await port.RenderAsync(unsupported, ceiling.Token);
                Assert.Equal(AwcPrerenderResultKind.Placeholder, fallback.Kind);
                Assert.DoesNotContain("shadowrootmode", fallback.Html);
            }
        }
        finally
        {
            await host.StopAsync(cancellation);
        }
    }

    [Theory]
    [InlineData("cancel")]
    [InlineData("worker exit")]
    [InlineData("host stop")]
    public async Task InterruptedWorkerReleasesActiveAndQueuedRenders(string interruption)
    {
        if (OperatingSystem.IsWindows())
        {
            Assert.Skip("The fixture uses an executable Unix wrapper for the configured Node path.");
            return;
        }

        var cancellation = TestContext.Current.CancellationToken;
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        deadline.CancelAfter(TimeSpan.FromSeconds(12));
        var directory = Directory.CreateTempSubdirectory("awc-ssr-queue-");
        try
        {
            var fixture = Path.Combine(directory.FullName, "worker-fixture.mjs");
            var entered = Path.Combine(directory.FullName, "entered");
            var exit = Path.Combine(directory.FullName, "exit");
            var wrapper = Path.Combine(directory.FullName, "node-wrapper");
            await File.WriteAllTextAsync(fixture, """
                import { pathToFileURL } from 'node:url';
                import { existsSync } from 'node:fs';
                import { readFile, writeFile } from 'node:fs/promises';

                const worker = pathToFileURL(process.argv[2]);
                const { readFrames, writeFrame } = await import(new URL('framing.mjs', worker));
                const manifest = JSON.parse(await readFile(new URL('core-package.json', worker), 'utf8'));
                const send = (message) => writeFrame(process.stdout, JSON.stringify(message));
                await send({ type: 'hello', protocol: 1, nodeVersion: process.versions.node, coreVersion: manifest.version });
                for await (const frame of readFrames(process.stdin, 64 * 1024)) {
                  const { id, request } = JSON.parse(frame);
                  if (request.props.value === 'stall') {
                    await writeFile(process.argv[3], String(process.pid));
                    while (!existsSync(process.argv[4])) {
                      await new Promise(resolve => setTimeout(resolve, 20));
                    }
                    process.kill(process.pid, 'SIGKILL');
                  }
                  await send({ type: 'result', id, outcome: 'host', html: '<awc-text-field></awc-text-field>' });
                }
                """, cancellation);
            var node = Environment.GetEnvironmentVariable("AWC_SSR_TEST_NODE") ?? "node";
            await File.WriteAllTextAsync(wrapper,
                $"#!/bin/sh\nexec {ShellArgument(node)} {ShellArgument(fixture)} \"$@\" {ShellArgument(entered)} {ShellArgument(exit)}\n", cancellation);
            File.SetUnixFileMode(wrapper, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);

            // The test deadline expires before the normal render timeout.
            // A stranded request cannot pass simply by timing out.
            using var host = BuildHost(wrapper, options => options.QueueCapacity = 1,
                renderCeiling: TimeSpan.FromSeconds(30));
            await host.StartAsync(cancellation);
            try
            {
                using var scope = host.Services.CreateScope();
                var port = scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
                await WaitForWorker(port, deadline.Token);

                using var cancelActive = CancellationTokenSource.CreateLinkedTokenSource(deadline.Token);
                using var cancelQueued = CancellationTokenSource.CreateLinkedTokenSource(deadline.Token);
                var active = port.RenderAsync(new MdTextFieldPrerenderRequest { Value = "stall" }, cancelActive.Token).AsTask();
                while (!File.Exists(entered))
                    await Task.Delay(10, deadline.Token);

                var queued = port.RenderAsync(new MdTextFieldPrerenderRequest { Value = "queued" }, cancelQueued.Token).AsTask();
                Assert.False(queued.IsCompleted);
                var overload = await port.RenderAsync(new MdTextFieldPrerenderRequest { Value = "overload" }, deadline.Token);
                Assert.Equal(AwcPrerenderResultKind.Placeholder, overload.Kind);

                await cancelQueued.CancelAsync();
                Assert.Equal(AwcPrerenderResultKind.Placeholder, (await queued.WaitAsync(deadline.Token)).Kind);
                var replacement = port.RenderAsync(new MdTextFieldPrerenderRequest { Value = "replacement" }, deadline.Token).AsTask();
                Assert.False(replacement.IsCompleted);

                switch (interruption)
                {
                    case "cancel":
                        await cancelActive.CancelAsync();
                        break;
                    case "worker exit":
                        await File.WriteAllTextAsync(exit, "", deadline.Token);
                        break;
                    case "host stop":
                        await host.StopAsync(deadline.Token);
                        break;
                }

                Assert.Equal(AwcPrerenderResultKind.Placeholder, (await active.WaitAsync(deadline.Token)).Kind);
                Assert.Equal(AwcPrerenderResultKind.Placeholder, (await replacement.WaitAsync(deadline.Token)).Kind);
                if (interruption != "host stop")
                    await WaitForWorker(port, deadline.Token);
            }
            finally
            {
                await host.StopAsync(cancellation);
            }
        }
        finally
        {
            directory.Delete(recursive: true);
        }
    }

    [Fact]
    public async Task ExitedWorkerWithInheritedStderrDoesNotDelayItsReplacement()
    {
        if (OperatingSystem.IsWindows())
        {
            Assert.Skip("The fixture uses an executable Unix wrapper and a detached descendant.");
            return;
        }

        var cancellation = TestContext.Current.CancellationToken;
        var directory = Directory.CreateTempSubdirectory("awc-ssr-stderr-");
        var wrapper = Path.Combine(directory.FullName, "node-wrapper");
        var fixture = Path.Combine(directory.FullName, "retain.mjs");
        var firstPid = Path.Combine(directory.FullName, "first");
        var retainedPid = Path.Combine(directory.FullName, "retained");
        var replacementPid = Path.Combine(directory.FullName, "replacement");

        try
        {
            await File.WriteAllTextAsync(fixture, """
                import { spawn } from 'node:child_process';
                import { writeFileSync } from 'node:fs';
                const descendant = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 15000)'], {
                  stdio: ['ignore', 'ignore', 2], detached: true,
                });
                descendant.unref();
                writeFileSync(process.argv[3], String(descendant.pid));
                writeFileSync(process.argv[2], String(process.pid));
                process.exit(1);
                """, cancellation);

            var node = Environment.GetEnvironmentVariable("AWC_SSR_TEST_NODE") ?? "node";
            await File.WriteAllTextAsync(wrapper, $"""
                #!/bin/sh
                if [ ! -e {ShellArgument(firstPid)} ]; then
                    exec {ShellArgument(node)} {ShellArgument(fixture)} {ShellArgument(firstPid)} {ShellArgument(retainedPid)}
                fi
                printf '%s' "$$" > {ShellArgument(replacementPid)}
                exec {ShellArgument(node)} "$@"
                """, cancellation);
            File.SetUnixFileMode(wrapper, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);

            using var log = new ThrowingWarningLog("AWC3003");
            using var host = BuildHost(wrapper, options => options.StartupTimeout = TimeSpan.FromSeconds(1),
                logging => logging.AddProvider(log));
            await host.StartAsync(cancellation);
            try
            {
                using var scope = host.Services.CreateScope();
                var port = scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
                using var ceiling = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
                ceiling.CancelAfter(TimeSpan.FromSeconds(4));
                await WaitForWorker(port, ceiling.Token);

                Assert.False(IsProcessAlive(await ReadPid(firstPid, cancellation)));
                Assert.True(IsProcessAlive(await ReadPid(retainedPid, cancellation)));
                Assert.True(IsProcessAlive(await ReadPid(replacementPid, cancellation)));
                Assert.Equal("AWC3003", (await log.Observed.Task.WaitAsync(ceiling.Token)).Split(':')[0]);
            }
            finally
            {
                using var stopping = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
                stopping.CancelAfter(TimeSpan.FromSeconds(4));
                await host.StopAsync(stopping.Token);
            }

            Assert.False(IsProcessAlive(await ReadPid(replacementPid, cancellation)));
        }
        finally
        {
            if (File.Exists(retainedPid))
            {
                var pid = await ReadPid(retainedPid, CancellationToken.None);
                if (IsProcessAlive(pid))
                {
                    using var descendant = Process.GetProcessById(pid);
                    descendant.Kill();
                }
            }
            directory.Delete(recursive: true);
        }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task TimingListenersCannotCancelAnAcceptedReplyOrRetireItsWorker(bool throws)
    {
        using var host = BuildHost(Environment.GetEnvironmentVariable("AWC_SSR_TEST_NODE"));
        var cancellation = TestContext.Current.CancellationToken;
        using var ceiling = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        ceiling.CancelAfter(TimeSpan.FromSeconds(15));
        await host.StartAsync(cancellation);
        try
        {
            using var scope = host.Services.CreateScope();
            var port = scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
            await WaitForWorker(port, ceiling.Token);
            var supervisor = host.Services.GetServices<IHostedService>()
                .Single(service => service.GetType().Name == "SsrSupervisor");
            var field = supervisor.GetType().GetField("_meter", BindingFlags.Instance | BindingFlags.NonPublic);
            var meter = Assert.IsType<Meter>(field!.GetValue(supervisor));
            using var caller = CancellationTokenSource.CreateLinkedTokenSource(ceiling.Token);
            var firstTiming = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            var samples = 0;
            using var listener = new MeterListener();
            listener.InstrumentPublished = (instrument, target) =>
            {
                if (ReferenceEquals(instrument.Meter, meter) && instrument.Name == "awc.ssr.queue.residence")
                    target.EnableMeasurementEvents(instrument);
            };
            listener.SetMeasurementEventCallback<double>((_, _, _, _) =>
            {
                if (Interlocked.Increment(ref samples) != 1)
                    return;
                firstTiming.TrySetResult();
                if (throws)
                    throw new InvalidOperationException("test metrics listener");
                caller.Cancel();
            });
            listener.Start();

            var first = await port.RenderAsync(new MdTextFieldPrerenderRequest { Value = "first" }, caller.Token);
            await firstTiming.Task.WaitAsync(ceiling.Token);
            Assert.Equal(AwcPrerenderResultKind.Host, first.Kind);
            var next = await port.RenderAsync(new MdTextFieldPrerenderRequest { Value = "second" }, ceiling.Token);
            Assert.Equal(AwcPrerenderResultKind.Host, next.Kind);
        }
        finally
        {
            await host.StopAsync(cancellation);
        }
    }

    [Fact]
    public async Task MeasurementCallbacksCannotInterruptQueueAdmissionOrDiscardAReply()
    {
        using var host = BuildHost(Environment.GetEnvironmentVariable("AWC_SSR_TEST_NODE"));
        var cancellation = TestContext.Current.CancellationToken;
        using var ceiling = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        ceiling.CancelAfter(TimeSpan.FromSeconds(15));
        await host.StartAsync(cancellation);
        try
        {
            using var scope = host.Services.CreateScope();
            var port = scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
            await WaitForWorker(port, ceiling.Token);
            var supervisor = host.Services.GetServices<IHostedService>()
                .Single(service => service.GetType().Name == "SsrSupervisor");
            var meter = Assert.IsType<Meter>(supervisor.GetType()
                .GetField("_meter", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(supervisor));

            using var listener = new MeterListener();
            var collecting = false;
            var lastDepth = -1L;
            var outcomes = 0;
            var durations = 0;
            listener.InstrumentPublished = (instrument, target) =>
            {
                if (ReferenceEquals(instrument.Meter, meter) &&
                    instrument.Name is "awc.ssr.queue" or "awc.ssr.renders" or "awc.ssr.duration")
                    target.EnableMeasurementEvents(instrument);
            };
            listener.SetMeasurementEventCallback<long>((instrument, measurement, _, _) =>
            {
                if (instrument.Name == "awc.ssr.queue" && collecting)
                {
                    lastDepth = measurement;
                    return;
                }

                if (instrument.Name == "awc.ssr.renders") Interlocked.Increment(ref outcomes);
                throw new InvalidOperationException("test metrics listener");
            });
            listener.SetMeasurementEventCallback<double>((_, _, _, _) =>
            {
                Interlocked.Increment(ref durations);
                throw new InvalidOperationException("test metrics listener");
            });
            listener.Start();

            var first = await port.RenderAsync(new MdTextFieldPrerenderRequest { Value = "first" }, ceiling.Token);
            var second = await port.RenderAsync(new MdTextFieldPrerenderRequest { Value = "second" }, ceiling.Token);
            Assert.Equal(AwcPrerenderResultKind.Host, first.Kind);
            Assert.Equal(AwcPrerenderResultKind.Host, second.Kind);
            Assert.Equal(2, outcomes);
            Assert.Equal(2, durations);

            collecting = true;
            listener.RecordObservableInstruments();
            Assert.Equal(0, lastDepth);
        }
        finally
        {
            await host.StopAsync(cancellation);
        }
    }

    [Fact]
    public async Task SynchronizedMaximumSizeBurstReservesBeforeEncodingAndReleasesFailedAdmissions()
    {
        const int capacity = 2;
        const int burstSize = 10;
        const int requestLimit = 64 * 1024;
        using var host = BuildHost(Environment.GetEnvironmentVariable("AWC_SSR_TEST_NODE"), options => options.QueueCapacity = capacity);
        var cancellation = TestContext.Current.CancellationToken;
        using var ceiling = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        ceiling.CancelAfter(TimeSpan.FromSeconds(15));
        await host.StartAsync(cancellation);
        try
        {
            using var scope = host.Services.CreateScope();
            await WaitForWorker(scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>(), ceiling.Token);

            var value = new string('<', 8192);
            var label = new string('L', 8192);
            byte[] Encode(long id, string supportingText) => JsonSerializer.SerializeToUtf8Bytes(new
            {
                type = "render", id,
                request = new { kind = "text", props = new { value, label, supportingText, variant = "outlined" } },
            });
            // Leave room for changes in the correlation ID's decimal width.
            var input = new string('s', requestLimit - 32 - Encode(0, "").Length);
            Assert.InRange(Encode(long.MaxValue, input).Length, requestLimit - 32, requestLimit);

            using var caller = CancellationTokenSource.CreateLinkedTokenSource(ceiling.Token);
            Assert.Equal("Cancelled", await Submit(host, input, (id, text) =>
            {
                caller.Cancel();
                return Encode(id, text);
            }, caller.Token));
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                Submit(host, input, (_, _) => throw new InvalidOperationException("Failed encoding"), ceiling.Token));
            Assert.Equal("TooLarge", await Submit(host, input, (_, _) => new byte[requestLimit + 1], ceiling.Token));
            Assert.Equal("Host", await Submit(host, input, Encode, ceiling.Token));

            using var start = new Barrier(burstSize);
            using var release = new ManualResetEventSlim();
            var reservationsFilled = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            var surplusRejected = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            var encoders = 0;
            var refusals = 0;
            byte[] PauseEncoding(long id, string text)
            {
                if (Interlocked.Increment(ref encoders) == capacity)
                    reservationsFilled.TrySetResult();
                release.Wait(ceiling.Token);
                return Encode(id, text);
            }

            var burst = Enumerable.Range(0, burstSize).Select(_ => Task.Factory.StartNew(async () =>
            {
                start.SignalAndWait(ceiling.Token);
                var result = await Submit(host, input, PauseEncoding, ceiling.Token);
                if (result == "Overloaded" && Interlocked.Increment(ref refusals) == burstSize - capacity)
                    surplusRejected.TrySetResult();
                return result;
            }, CancellationToken.None, TaskCreationOptions.LongRunning, TaskScheduler.Default).Unwrap()).ToArray();

            try
            {
                await reservationsFilled.Task.WaitAsync(ceiling.Token);
                await surplusRejected.Task.WaitAsync(ceiling.Token);
                Assert.Equal(capacity, Volatile.Read(ref encoders));
            }
            finally
            {
                release.Set();
                await Task.WhenAll(burst);
            }

            var outcomes = await Task.WhenAll(burst);
            Assert.Equal(capacity, outcomes.Count(outcome => outcome == "Host"));
            Assert.Equal(burstSize - capacity, outcomes.Count(outcome => outcome == "Overloaded"));
        }
        finally
        {
            await host.StopAsync(cancellation);
        }
    }

    // Call the same admission path used by RenderAsync while controlling the
    // synchronous serializer. The shipped assembly grants no test friend access.
    private static async Task<string> Submit(IHost host, string input, Func<long, string, byte[]> encode, CancellationToken token)
    {
        var type = typeof(AwcSsrOptions).Assembly.GetType("Awc.Blazor.Ssr.SsrSupervisor", throwOnError: true)!;
        var admission = type.GetMethod("AdmitAndRenderAsync", BindingFlags.Instance | BindingFlags.NonPublic)!
            .MakeGenericMethod(typeof(string));
        var result = admission.Invoke(host.Services.GetRequiredService(type), [input, encode, token])!;
        var task = (Task)result.GetType().GetMethod("AsTask")!.Invoke(result, null)!;
        await task;
        var reply = task.GetType().GetProperty("Result")!.GetValue(task)!;
        return reply.GetType().GetProperty("Outcome")!.GetValue(reply)!.ToString()!;
    }

    private static async Task<int> ReadPid(string path, CancellationToken cancellationToken) =>
        int.Parse(await File.ReadAllTextAsync(path, cancellationToken), System.Globalization.CultureInfo.InvariantCulture);

    private static bool IsProcessAlive(int pid)
    {
        try
        {
            using var process = Process.GetProcessById(pid);
            return !process.HasExited;
        }
        catch (ArgumentException)
        {
            return false;
        }
    }

    private static async Task WaitForWorker(IAwcPrerenderer port, CancellationToken cancellationToken)
    {
        var request = new MdTextFieldPrerenderRequest();
        while ((await port.RenderAsync(request, cancellationToken)).Kind != AwcPrerenderResultKind.Host)
            await Task.Delay(25, cancellationToken);
    }

    private static string ShellArgument(string value) => "'" + value.Replace("'", """'"'"'""") + "'";

    private sealed class InactiveProviderLog : ILoggerProvider, ILogger
    {
        internal TaskCompletionSource Seen { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => logLevel == LogLevel.Warning;
        public void Log<TState>(LogLevel level, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            if (level == LogLevel.Warning && formatter(state, exception).StartsWith("AWC3001:", StringComparison.Ordinal))
                Seen.TrySetResult();
        }

        public void Dispose() { }
    }

    [Fact]
    public async Task RejectedRenderDoesNotWaitForItsSanitizedDiagnostic()
    {
        using var log = new RejectedRenderLog();
        var builder = Host.CreateApplicationBuilder();
        builder.Logging.AddFilter("Awc.Blazor.Ssr.SsrSupervisor", LogLevel.Debug);
        builder.Logging.AddProvider(log);
        builder.Services.AddAwcBlazorSsr();
        using var host = builder.Build();
        var cancellation = TestContext.Current.CancellationToken;
        await host.StartAsync(cancellation);
        try
        {
            using var scope = host.Services.CreateScope();
            var port = scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
            var rendering = Task.Run(async () => await port.RenderAsync(new MdTextFieldPrerenderRequest
            {
                Label = "Sensitive example",
                Value = new string('x', 8193),
            }, cancellation), cancellation);
            var message = await log.Observed.Task.WaitAsync(TimeSpan.FromSeconds(5), cancellation);
            Assert.Equal("AWC3005: The Node SSR render ended with TooLarge.", message);
            var result = await rendering.WaitAsync(TimeSpan.FromSeconds(3), cancellation);
            Assert.Equal(AwcPrerenderResultKind.Placeholder, result.Kind);
        }
        finally
        {
            log.Release.TrySetResult();
            await host.StopAsync(cancellation);
        }
    }

    private sealed class RejectedRenderLog : ILoggerProvider, ILogger
    {
        internal TaskCompletionSource<string> Observed { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        internal TaskCompletionSource Release { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => logLevel == LogLevel.Debug;
        public void Log<TState>(LogLevel level, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            if (level != LogLevel.Debug) return;
            var message = formatter(state, exception);
            if (!message.StartsWith("AWC3005:", StringComparison.Ordinal)) return;

            Observed.TrySetResult(message);
            Release.Task.GetAwaiter().GetResult();
            throw new InvalidOperationException("test log provider");
        }

        public void Dispose() { }
    }

    [Fact]
    public async Task WorkerStderrDrainsWhileTheWarningSinkThrows()
    {
        if (OperatingSystem.IsWindows())
        {
            Assert.Skip("The fixture uses an executable Unix wrapper.");
            return;
        }

        var cancellation = TestContext.Current.CancellationToken;
        using var ceiling = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        ceiling.CancelAfter(TimeSpan.FromSeconds(10));
        var directory = Directory.CreateTempSubdirectory("awc-ssr-stderr-drain-");
        try
        {
            var wrapper = Path.Combine(directory.FullName, "node-wrapper");
            var node = Environment.GetEnvironmentVariable("AWC_SSR_TEST_NODE") ?? "node";
            await File.WriteAllTextAsync(wrapper, $"""
                #!/bin/sh
                printf '%s' 'private worker output' >&2
                head -c 262144 /dev/zero >&2
                exec {ShellArgument(node)} "$@"
                """, cancellation);
            File.SetUnixFileMode(wrapper, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);

            using var log = new ThrowingWarningLog("AWC3004");
            using var host = BuildHost(wrapper, configureLogging: logging => logging.AddProvider(log));
            await host.StartAsync(cancellation);
            try
            {
                using var scope = host.Services.CreateScope();
                await WaitForWorker(scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>(), ceiling.Token);
                Assert.Equal("AWC3004: The Node SSR worker emitted diagnostic output.",
                    await log.Observed.Task.WaitAsync(ceiling.Token));
            }
            finally
            {
                await host.StopAsync(cancellation);
            }
        }
        finally
        {
            directory.Delete(recursive: true);
        }
    }

    private sealed class ThrowingWarningLog(string diagnosticId) : ILoggerProvider, ILogger
    {
        internal TaskCompletionSource<string> Observed { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => logLevel == LogLevel.Warning;
        public void Log<TState>(LogLevel level, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            if (level != LogLevel.Warning) return;
            var message = formatter(state, exception);
            if (!message.StartsWith(diagnosticId + ":", StringComparison.Ordinal)) return;
            Observed.TrySetResult(message);
            throw new InvalidOperationException("test warning log provider");
        }

        public void Dispose() { }
    }

    private static IHost BuildHost(string? nodePath, Action<AwcSsrOptions>? configure = null,
        Action<ILoggingBuilder>? configureLogging = null, TimeSpan? renderCeiling = null)
    {
        var builder = Host.CreateApplicationBuilder();
        configureLogging?.Invoke(builder.Logging);
        builder.Services.AddAwcBlazorSsr(options =>
        {
            options.NodePath = nodePath;
            configure?.Invoke(options);
        }, options => options.ServerRenderCeiling = renderCeiling ?? TimeSpan.FromSeconds(5));
        builder.Services.AddAwcBlazorSsr();
        return builder.Build();
    }
}
