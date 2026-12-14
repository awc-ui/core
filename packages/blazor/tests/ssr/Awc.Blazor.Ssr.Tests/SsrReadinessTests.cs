using System.Diagnostics;
using Awc.Blazor.Prerendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Hosting;
using Xunit;

namespace Awc.Blazor.Ssr.Tests;

public sealed class SsrReadinessTests
{
    [Fact]
    public async Task BrowserOnlyHostPublishesNoRendererEntry()
    {
        var builder = Host.CreateApplicationBuilder();
        builder.Services.AddAwcBlazor();
        builder.Services.AddHealthChecks().AddAwcSsrReadiness();
        using var host = builder.Build();
        var cancellation = TestContext.Current.CancellationToken;
        await host.StartAsync(cancellation);
        try
        {
            var report = await host.Services.GetRequiredService<HealthCheckService>().CheckHealthAsync(cancellation);
            Assert.Equal(HealthStatus.Healthy, report.Status);
            Assert.Empty(report.Entries);
        }
        finally
        {
            await host.StopAsync(cancellation);
        }
    }

    [Theory]
    [InlineData(false, HealthStatus.Degraded)]
    [InlineData(true, HealthStatus.Unhealthy)]
    public async Task FailedRendererDoesNotAffectTheHostsLivenessCheck(bool strict, HealthStatus expected)
    {
        var absentNode = Path.Combine(Path.GetTempPath(), Guid.NewGuid().ToString("N"), "node");
        using var host = BuildHost(absentNode, strict);
        var cancellation = TestContext.Current.CancellationToken;
        await host.StartAsync(cancellation);
        try
        {
            var checks = host.Services.GetRequiredService<HealthCheckService>();
            var readiness = await checks.CheckHealthAsync(check => check.Tags.Contains("ready"), cancellation);
            Assert.Equal(expected, readiness.Entries["awc-ssr"].Status);
            var liveness = await checks.CheckHealthAsync(_ => false, cancellation);
            Assert.Equal(HealthStatus.Healthy, liveness.Status);
            Assert.Empty(liveness.Entries);
        }
        finally
        {
            await host.StopAsync(cancellation);
        }
    }

    [Fact]
    public async Task RealWorkerExitInvalidatesReadinessUntilItsReplacementPassesAProbe()
    {
        if (OperatingSystem.IsWindows())
        {
            Assert.Skip("The test uses an executable Unix wrapper.");
            return;
        }

        var cancellation = TestContext.Current.CancellationToken;
        using var ceiling = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        ceiling.CancelAfter(TimeSpan.FromSeconds(18));
        var directory = Directory.CreateTempSubdirectory("awc-ssr-health-restart-");
        var launches = Path.Combine(directory.FullName, "launches");
        var release = Path.Combine(directory.FullName, "release");
        var wrapper = Path.Combine(directory.FullName, "node");
        try
        {
            await File.WriteAllTextAsync(wrapper, $"""
                #!/bin/sh
                if [ -e {Shell(launches)} ] && [ ! -e {Shell(release)} ]; then
                    while [ ! -e {Shell(release)} ]; do sleep 0.02; done
                fi
                printf '%s\n' "$$" >> {Shell(launches)}
                exec {Shell(Node())} "$@"
                """, cancellation);
            File.SetUnixFileMode(wrapper, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
            using var host = BuildHost(wrapper);
            await host.StartAsync(cancellation);
            try
            {
                var checks = host.Services.GetRequiredService<HealthCheckService>();
                await WaitForStatus(checks, HealthStatus.Healthy, ceiling.Token);
                var firstPid = int.Parse(Assert.Single(await File.ReadAllLinesAsync(launches, ceiling.Token)),
                    System.Globalization.CultureInfo.InvariantCulture);
                using var first = Process.GetProcessById(firstPid);
                first.Kill();
                await first.WaitForExitAsync(ceiling.Token);
                await WaitForStatus(checks, HealthStatus.Degraded, ceiling.Token);

                await File.WriteAllTextAsync(release, "", ceiling.Token);
                await WaitForStatus(checks, HealthStatus.Healthy, ceiling.Token);
                var replaced = await File.ReadAllLinesAsync(launches, ceiling.Token);
                Assert.Equal(2, replaced.Length);
                Assert.NotEqual(replaced[0], replaced[1]);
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
    public async Task CachedReadinessDoesNotEnterAFullQueueAndPeriodicProbeRunsBeforeTheNextUserRender()
    {
        if (OperatingSystem.IsWindows())
        {
            Assert.Skip("The test uses an executable Unix wrapper.");
            return;
        }

        var cancellation = TestContext.Current.CancellationToken;
        using var ceiling = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        ceiling.CancelAfter(TimeSpan.FromSeconds(18));
        var directory = Directory.CreateTempSubdirectory("awc-ssr-health-load-");
        var activity = Path.Combine(directory.FullName, "activity");
        var release = Path.Combine(directory.FullName, "release");
        var fixture = Path.Combine(directory.FullName, "fixture.mjs");
        var wrapper = Path.Combine(directory.FullName, "node");
        try
        {
            await File.WriteAllTextAsync(fixture, """
                import { appendFileSync, existsSync, readFileSync } from 'node:fs';
                import { pathToFileURL } from 'node:url';
                import { setTimeout } from 'node:timers/promises';
                const worker = pathToFileURL(process.argv[2]);
                const [activity, release] = process.argv.slice(3);
                const { readFrames, writeFrame } = await import(new URL('framing.mjs', worker));
                const coreVersion = JSON.parse(readFileSync(new URL('core-package.json', worker))).version;
                const send = message => writeFrame(process.stdout, JSON.stringify(message));
                await send({ type: 'hello', protocol: 1, nodeVersion: process.versions.node, coreVersion });
                for await (const frame of readFrames(process.stdin, 64 * 1024)) {
                  const { id, request: { props } } = JSON.parse(frame);
                  const job = props.label === 'AWC SSR readiness' ? 'probe' : props.value;
                  appendFileSync(activity, job + '\n');
                  if (job === 'active') while (!existsSync(release)) await setTimeout(10);
                  await send({ type: 'result', id, outcome: 'host',
                    html: '<awc-text-field><template shadowrootmode="open"></template></awc-text-field>' });
                }
                """, cancellation);
            await File.WriteAllTextAsync(wrapper,
                $"#!/bin/sh\nexec {Shell(Node())} {Shell(fixture)} \"$@\" {Shell(activity)} {Shell(release)}\n", cancellation);
            File.SetUnixFileMode(wrapper, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);

            using var host = BuildHost(wrapper);
            await host.StartAsync(cancellation);
            try
            {
                var checks = host.Services.GetRequiredService<HealthCheckService>();
                await WaitForStatus(checks, HealthStatus.Healthy, ceiling.Token);
                using var scope = host.Services.CreateScope();
                var port = scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
                var active = port.RenderAsync(new MdTextFieldPrerenderRequest { Value = "active" }, ceiling.Token).AsTask();
                while (!(await File.ReadAllLinesAsync(activity, ceiling.Token)).Contains("active"))
                    await Task.Delay(10, ceiling.Token);

                var queued = port.RenderAsync(new MdTextFieldPrerenderRequest { Value = "queued" }, ceiling.Token).AsTask();
                Assert.False(queued.IsCompleted);
                Assert.Equal(AwcPrerenderResultKind.Placeholder,
                    (await port.RenderAsync(new MdTextFieldPrerenderRequest { Value = "overflow" }, ceiling.Token)).Kind);

                // Wait long enough for the periodic probe to be due while both user positions are occupied.
                await Task.Delay(TimeSpan.FromSeconds(5.25), ceiling.Token);
                for (var index = 0; index < 3; index++)
                    Assert.Equal(HealthStatus.Healthy, (await checks.CheckHealthAsync(ceiling.Token)).Status);
                Assert.Equal(new[] { "probe", "active" }, await File.ReadAllLinesAsync(activity, ceiling.Token));

                await File.WriteAllTextAsync(release, "", ceiling.Token);
                Assert.Equal(AwcPrerenderResultKind.Host, (await active).Kind);
                Assert.Equal(AwcPrerenderResultKind.Host, (await queued).Kind);
                Assert.Equal(new[] { "probe", "active", "probe", "queued" },
                    await File.ReadAllLinesAsync(activity, ceiling.Token));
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

    private static IHost BuildHost(string nodePath, bool strict = false)
    {
        var builder = Host.CreateApplicationBuilder();
        builder.Services.AddAwcBlazorSsr(options => { options.NodePath = nodePath; options.QueueCapacity = 1; },
            options => options.ServerRenderCeiling = TimeSpan.FromSeconds(9));
        builder.Services.AddHealthChecks().AddAwcSsrReadiness(strict);
        return builder.Build();
    }

    private static async Task WaitForStatus(HealthCheckService checks, HealthStatus status, CancellationToken cancellationToken)
    {
        while ((await checks.CheckHealthAsync(cancellationToken)).Status != status)
            await Task.Delay(15, cancellationToken);
    }

    private static string Node() => Environment.GetEnvironmentVariable("AWC_SSR_TEST_NODE") ?? "node";
    private static string Shell(string value) => "'" + value.Replace("'", """'"'"'""") + "'";
}
