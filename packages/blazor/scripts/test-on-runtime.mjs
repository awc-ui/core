// Runs the built .NET test assemblies on a chosen runtime major (AD-18, AD-19):
//   node scripts/test-on-runtime.mjs <major>
// The assemblies target net10.0. This checks with `dotnet --list-runtimes` that
// both shared frameworks are installed at <major> and that it is the highest
// installed, then runs the wrapper and SSR test assemblies
// with `dotnet exec --roll-forward LatestMajor`, so they execute on that
// runtime. Build them first (`test:dotnet` or `build:dotnet`).
import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const frameworks = ['Microsoft.NETCore.App', 'Microsoft.AspNetCore.App'];

export function parseRuntimes(output) {
  const runtimes = [];
  for (const line of output.split('\n')) {
    const match = /^\s*(\S+)\s+(\d+)\.(\d+)\.(\d+)(\S*)\s+\[/.exec(line);
    if (match) runtimes.push({ name: match[1], major: Number(match[2]), version: `${match[2]}.${match[3]}.${match[4]}${match[5]}` });
  }
  return runtimes;
}

// A prerelease runtime does not roll forward from a release one unless
// DOTNET_ROLL_FORWARD_TO_PRERELEASE=1, so it is set when the requested major is
// installed only as a prerelease. The tests assert the major they ran on from
// AWC_EXPECTED_RUNTIME_MAJOR.
export function runEnvironment(major, runtimes, base = {}) {
  const ofMajor = runtimes.filter(runtime => runtime.major === Number(major));
  const prereleaseOnly = ofMajor.length > 0 && ofMajor.every(runtime => runtime.version.includes('-'));
  return { ...base, AWC_EXPECTED_RUNTIME_MAJOR: String(Number(major)), ...(prereleaseOnly ? { DOTNET_ROLL_FORWARD_TO_PRERELEASE: '1' } : {}) };
}

export function checkRuntime(requested, runtimes) {
  const installed = runtimes.map(runtime => `${runtime.name} ${runtime.version}`).join(', ') || 'none';
  const major = Number(requested);
  if (!Number.isInteger(major) || major < 1) return { ok: false, error: `invalid runtime major "${requested}". Installed runtimes: ${installed}` };
  const problems = [];
  for (const framework of frameworks) {
    const ofFramework = runtimes.filter(runtime => runtime.name === framework);
    if (!ofFramework.some(runtime => runtime.major === major)) {
      problems.push(`${framework} ${major}.x is not installed`);
    } else if (Math.max(...ofFramework.map(runtime => runtime.major)) !== major) {
      problems.push(`${framework} ${major}.x is not the highest installed major, so roll-forward would select a newer one`);
    }
  }
  if (problems.length > 0) return { ok: false, error: `${problems.join('; ')}. Installed runtimes: ${installed}` };
  return { ok: true, error: null };
}

function main(argv) {
  if (argv.length !== 1) {
    console.error('usage: node scripts/test-on-runtime.mjs <major>');
    return 2;
  }
  const dotnet = process.env.AWC_DOTNET_BIN || 'dotnet';
  const list = spawnSync(dotnet, ['--list-runtimes'], { encoding: 'utf8' });
  if (list.status !== 0) {
    console.error(`${dotnet} --list-runtimes failed: ${list.error?.message ?? list.stderr}`);
    return 1;
  }
  const runtimes = parseRuntimes(list.stdout);
  const check = checkRuntime(argv[0], runtimes);
  if (!check.ok) {
    console.error(`Runtime ${argv[0]} unavailable: ${check.error}`);
    return 1;
  }
  const here = fileURLToPath(new URL('.', import.meta.url));
  const assemblies = [
    resolve(here, '../tests/Awc.Blazor.Tests/bin/Release/net10.0/Awc.Blazor.Tests.dll'),
    resolve(here, '../tests/ssr/Awc.Blazor.Ssr.Tests/bin/Release/net10.0/Awc.Blazor.Ssr.Tests.dll'),
  ];
  for (const assembly of assemblies) {
    if (!existsSync(assembly)) {
      console.error(`Missing ${assembly}; run test:dotnet first.`);
      return 1;
    }
  }
  for (const assembly of assemblies) {
    console.log(`Running ${assembly} on .NET ${argv[0]} (roll-forward LatestMajor)`);
    const run = spawnSync(dotnet, ['exec', '--roll-forward', 'LatestMajor', assembly], { stdio: 'inherit', env: runEnvironment(argv[0], runtimes, process.env) });
    if (run.status !== 0) {
      console.error(`${assembly} failed on .NET ${argv[0]} (exit ${run.status ?? run.error?.message})`);
      return 1;
    }
  }
  console.log(`Test assemblies passed on .NET ${argv[0]}.`);
  return 0;
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
