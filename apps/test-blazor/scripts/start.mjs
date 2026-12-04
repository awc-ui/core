import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../', import.meta.url));
const dotnet = process.env.AWC_DOTNET_BIN || 'dotnet';
const port = Number(process.env.AWC_BLAZOR_PORT ?? 5189);
const published = process.env.AWC_BLAZOR_PUBLISHED_DIR
  ? resolve(process.env.AWC_BLAZOR_PUBLISHED_DIR) : undefined;
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid Blazor port');
const env = {
  ...process.env,
  DOTNET_CLI_TELEMETRY_OPTOUT: '1',
  DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1',
  DOTNET_CLI_HOME: process.env.DOTNET_CLI_HOME || join(tmpdir(), 'awc-blazor-dotnet-home'),
  NUGET_PACKAGES: process.env.NUGET_PACKAGES || join(tmpdir(), 'awc-blazor-nuget'),
  ASPNETCORE_ENVIRONMENT: published ? 'Production' : 'Development',
};
if (!published) {
  const stage = spawn(process.execPath, ['scripts/stage-assets.mjs'], { cwd: app, stdio: 'inherit' });
  const [stageCode] = await once(stage, 'exit');
  if (stageCode !== 0) process.exit(stageCode ?? 1);
  const build = spawn(dotnet, ['build', 'server', '--configuration', 'Release', '--disable-build-servers', '-p:UseSharedCompilation=false'], {
    cwd: app, env, stdio: 'inherit',
  });
  const [buildCode] = await once(build, 'exit');
  if (buildCode !== 0) process.exit(buildCode ?? 1);
}
let web;
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  web?.kill('SIGTERM');
  process.exitCode = code;
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop());
const hostArgs = published ? ['Awc.Blazor.Prototype.dll']
  : ['run', '--project', 'server', '--configuration', 'Release', '--no-build', '--no-launch-profile'];
web = spawn(dotnet, [...hostArgs, '--urls', `http://127.0.0.1:${port}`], {
  cwd: published ?? app, env, stdio: 'inherit',
});
web.on('error', error => { console.error(error.message); stop(1); });
web.on('exit', code => stop(code ?? 1));
console.log(`Blazor laboratory starting: http://127.0.0.1:${port}/server`);
