import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const port = Number(process.env.AWC_OVERLAY_PREVIEW_PORT || 54841);
const core = new URL('../../../core/', import.meta.url);
const bundle = await build({
  entryPoints: [fileURLToPath(new URL('harness.ts', import.meta.url))],
  bundle: true, write: false, platform: 'browser', format: 'esm',
  alias: { '@awc-ui/core/interaction-motion': fileURLToPath(new URL('interaction-motion.mjs', core)) },
});
const html = `<!doctype html>
<html lang="en"><head><meta charset="UTF-8">
<meta name="awc-compat">
<meta name="awc-config" content='{"assetFailureMs":1800,"abandonmentMs":1000}'>
<style>
  awc-shell { display: contents }
  awc-dialog { --md-sys-motion-duration-medium2: 300ms }
</style></head>
<body><button id="trigger">Open overlay</button><button id="outside">Outside</button>
<main id="mount"></main><aside id="unowned">Unowned DOM</aside>
<script type="module" src="/harness.js"></script></body></html>`;
const prefix = '/_content/Awc.Blazor/v/1.0.0/core/components/';
createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  try {
    if (path === '/') {
      response.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
    } else if (path === '/harness.js') {
      response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(bundle.outputFiles[0].contents);
    } else if (path.startsWith(prefix) && /^[a-zA-Z0-9._-]+\.js$/.test(path.slice(prefix.length))) {
      const data = await readFile(new URL('dist/components/' + path.slice(prefix.length), core));
      response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(data);
    } else {
      response.writeHead(404).end();
    }
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1');
