import { Console } from 'node:console';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { readFrames, writeFrame } from './framing.mjs';
import { encodeSsrAttributes, escapeSsrAttribute } from './attributes.mjs';
import {
  renderButton, renderCheckbox, renderSelect, renderTextField,
  validateButtonRequest, validateCheckboxRequest, validateSelectRequest, validateTextFieldRequest,
} from './renderer-core.mjs';

import { renderCatalog, validateCatalogRequest } from './catalog-renderer.mjs';

const protocol = 1;
const requestLimit = 64 * 1024;
const responseLimit = 1024 * 1024;
const hydratePath = new URL('./hydrate/index.mjs', import.meta.url);
const stdout = process.stdout;
globalThis.console = new Console(process.stderr, process.stderr);

async function main() {
  const stamp = JSON.parse(await readFile(new URL('./core-package.json', import.meta.url), 'utf8'));
  const hash = (await readFile(new URL('./hydrate.sha256', import.meta.url), 'utf8')).trim().toLowerCase();
  if (stamp.name !== '@awc-ui/core' || typeof stamp.version !== 'string' ||
      !/^[a-f0-9]{64}$/.test(hash) || (await stat(hydratePath)).size > 16 * 1024 * 1024 ||
      createHash('sha256').update(await readFile(hydratePath)).digest('hex') !== hash) {
    throw new Error('Invalid Core hydrate assets');
  }
  const { renderToString } = await import(hydratePath.href);
  if (typeof renderToString !== 'function') throw new Error('Invalid Core hydrate module');

  await writeFrame(stdout, JSON.stringify({
    type: 'hello', protocol, nodeVersion: process.versions.node, coreVersion: stamp.version,
  }));

  for await (const frame of readFrames(process.stdin, requestLimit)) {
    const message = JSON.parse(frame);
    if (message?.type !== 'render' || !Number.isSafeInteger(message.id) || message.id < 1 ||
        Object.keys(message).length !== 3 || !Object.hasOwn(message, 'request')) {
      throw new Error('Invalid render envelope');
    }
    const result = await render(renderToString, message);
    const json = JSON.stringify(result);
    await writeFrame(stdout, Buffer.byteLength(json) > responseLimit
      ? JSON.stringify({ type: 'result', id: message.id, outcome: 'too_large' })
      : json);
  }
}

async function render(renderToString, { id, request }) {
  const reply = { type: 'result', id };
  const renderers = {
    catalog: [validateCatalogRequest, tree => renderCatalog(renderToString, encodeSsrAttributes, escapeSsrAttribute, tree)],
    button: [validateButtonRequest, props => renderButton(renderToString, encodeSsrAttributes, escapeSsrAttribute, props)],
    text: [validateTextFieldRequest, props => renderTextField(renderToString, encodeSsrAttributes, escapeSsrAttribute, props)],
    checkbox: [validateCheckboxRequest, props => renderCheckbox(renderToString, encodeSsrAttributes,
      escapeSsrAttribute, props, `awc-ssr-checkbox-label-${randomUUID()}`)],
    select: [validateSelectRequest, props => renderSelect(renderToString, encodeSsrAttributes, escapeSsrAttribute, props)],
  };
  const kind = request?.kind;
  if (typeof kind !== 'string' || !Object.hasOwn(renderers, kind)) return { ...reply, outcome: 'malformed' };
  const [validate, renderControl] = renderers[kind];
  const props = validate(request);
  if (!props) return { ...reply, outcome: 'malformed' };

  try {
    const { html } = await renderControl(props);
    return { ...reply, outcome: 'host', html };
  } catch {
    return { ...reply, outcome: 'internal' };
  }
}

main().catch(() => {
  process.stderr.write('AWC SSR worker stopped.\n');
  process.exitCode = 1;
  process.stdin.destroy();
});
