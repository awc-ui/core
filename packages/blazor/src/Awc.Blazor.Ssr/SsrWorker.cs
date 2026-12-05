using System.Diagnostics;

namespace Awc.Blazor.Ssr;

internal sealed class SsrWorker : IAsyncDisposable
{
    private static readonly TimeSpan StderrDrainGrace = TimeSpan.FromMilliseconds(100);
    private readonly Process _process;
    private readonly Stream _error;
    private readonly CancellationTokenSource _stopStderr = new();
    private readonly Task _stderr;

    private SsrWorker(Process process, Action stderrDiscarded)
    {
        _process = process;
        Input = process.StandardInput.BaseStream;
        Output = process.StandardOutput.BaseStream;
        _error = process.StandardError.BaseStream;
        Exited = process.WaitForExitAsync();
        _stderr = ReadStderrAsync(_error, stderrDiscarded, _stopStderr.Token);
    }

    internal Task Exited { get; }
    internal Stream Input { get; }
    internal Stream Output { get; }

    internal static SsrWorker Start(AwcSsrOptions options, Action stderrDiscarded)
    {
        var directory = Path.Combine(AppContext.BaseDirectory, "awc-ssr");
        var workerPath = Path.Combine(directory, "worker.mjs");
        if (!File.Exists(workerPath))
            throw new FileNotFoundException("The packaged SSR worker is unavailable.");

        var startInfo = new ProcessStartInfo
        {
            FileName = options.NodePath ?? "node",
            WorkingDirectory = directory,
            UseShellExecute = false,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };
        startInfo.ArgumentList.Add(workerPath);
        startInfo.Environment.Remove("NODE_OPTIONS");
        startInfo.Environment.Remove("NODE_PATH");

        var process = Process.Start(startInfo) ?? throw new InvalidOperationException("Node did not start.");
        return new SsrWorker(process, stderrDiscarded);
    }

    private static async Task ReadStderrAsync(Stream stderr, Action stderrDiscarded, CancellationToken cancellationToken)
    {
        var buffer = new byte[1024];
        try
        {
            if (await stderr.ReadAsync(buffer, cancellationToken) > 0)
            {
                // Node and its dependencies can emit input values. Drain the pipe
                // without forwarding its bytes or forming unbounded lines.
                cancellationToken.ThrowIfCancellationRequested();
                stderrDiscarded();
                while (await stderr.ReadAsync(buffer, cancellationToken) > 0) { }
            }
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) { }
        catch (IOException) { }
        catch (ObjectDisposedException) { }
    }

    public async ValueTask DisposeAsync()
    {
        try
        {
            if (!_process.HasExited)
            {
                try { _process.Kill(entireProcessTree: true); }
                catch (InvalidOperationException) when (_process.HasExited) { }
                // If the OS cannot terminate Node, never launch a second worker
                // while the first one is still alive.
                catch (System.ComponentModel.Win32Exception) { }
            }

            await Exited;
        }
        finally
        {
            try
            {
                // Exited only describes the child we supervise. An inherited
                // stderr handle can remain open in a descendant after that exit.
                await _stderr.WaitAsync(StderrDrainGrace);
            }
            catch (TimeoutException) { }
            finally
            {
                _stopStderr.Cancel();
                _error.Dispose();
                Input.Dispose();
                Output.Dispose();
                _stopStderr.Dispose();
                _process.Dispose();
            }
        }
    }
}
