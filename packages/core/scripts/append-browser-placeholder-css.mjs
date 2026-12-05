import { appendFile, readFile } from 'node:fs/promises';

const source = new URL('../css/browser-placeholder.css', import.meta.url);
const preUpgrade = new URL('../dist/md3/pre-upgrade.css', import.meta.url);

// The pre-upgrade generator rewrites this file before each production build.
await appendFile(preUpgrade, await readFile(source));
