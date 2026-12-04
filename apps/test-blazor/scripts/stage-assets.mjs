import { realpathSync } from 'node:fs';
import { cp, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTabsAdapter } from '../tabs/build.mjs';

const app = fileURLToPath(new URL('../', import.meta.url));
const core = fileURLToPath(new URL('../../../packages/core/', import.meta.url));
const wwwroot = join(app, 'server/wwwroot/awc');

/** Stage standalone Core for the reconciler fixture and the laboratory Tabs adapter. */
export async function stageAssets({ destination = wwwroot } = {}) {
  await mkdir(destination, { recursive: true });
  for (const filename of ['bridge.mjs', 'asset-manifest.json', 'material-symbols-outlined.woff2']) {
    await rm(join(destination, filename), { force: true });
  }
  await rm(join(destination, 'esm'), { recursive: true, force: true });
  await cp(join(core, 'dist/esm'), join(destination, 'esm'), { recursive: true });
  await cp(join(core, 'dist/md3/md3.css'), join(destination, 'tokens.css'));
  await buildTabsAdapter(join(destination, 'tabs/adapter.mjs'));
}

// Real paths on both sides: Node resolves symlinks in import.meta.url, not in argv.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [destination, ...extra] = process.argv.slice(2);
  if (extra.length) throw new Error('Usage: stage-assets.mjs [destination]');
  await stageAssets({ destination });
  console.log('Staged standalone Core and Tabs test assets. The library serves its versioned assets.');
}
