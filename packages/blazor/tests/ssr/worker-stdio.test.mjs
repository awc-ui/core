import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseFragment } from 'parse5';
import { readFrames, writeFrame } from '../../src/Awc.Blazor.Ssr/node/framing.mjs';

const nodeDir = new URL('../../src/Awc.Blazor.Ssr/node/', import.meta.url);
const hydrate = new URL('../node_modules/@awc-ui/core/hydrate/index.mjs',
  new URL('../', import.meta.url));
const coreManifest = new URL('../package.json', hydrate);
const header = (size) => {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32BE(size);
  return buffer;
};

test('framing handles fragmented and adjacent UTF-8 messages and rejects invalid lengths and data', async () => {
  const a = Buffer.from('{"label":"Å"}');
  const b = Buffer.from('{}');
  const bytes = Buffer.concat([header(a.length), a, header(b.length), b]);
  const fragmented = Array.from(bytes, byte => Buffer.from([byte]));
  assert.deepEqual(await Array.fromAsync(readFrames(Readable.from(fragmented), 32)), [a.toString(), '{}']);

  for (const broken of [header(0), header(33), header(5), Buffer.concat([header(1), Buffer.from([0xff])])]) {
    await assert.rejects(Array.fromAsync(readFrames(Readable.from([broken]), 32)));
  }
});

// Allow time for test fixture copying, process startup, and assertions on busy runners.
test('real worker negotiates Core and renders independent typed controls over stdio', { timeout: 60_000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'awc-ssr-worker-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(join(directory, 'hydrate'));
  for (const name of ['worker.mjs', 'renderer-core.mjs', 'framing.mjs', 'catalog-renderer.mjs', 'catalog-children.mjs', 'catalog-data.mjs', 'catalog-table.mjs', 'catalog-metadata.generated.json']) {
    await cp(fileURLToPath(new URL(name, nodeDir)), join(directory, name));
  }
  const bytes = await readFile(hydrate);
  const manifest = await readFile(coreManifest);
  await writeFile(join(directory, 'hydrate/index.mjs'), bytes);
  await writeFile(join(directory, 'core-package.json'), manifest);
  await cp(new URL('./ssr/attributes.mjs', coreManifest), join(directory, 'attributes.mjs'));
  await writeFile(join(directory, 'hydrate.sha256'), createHash('sha256').update(bytes).digest('hex'));

  const child = spawn(process.execPath, [join(directory, 'worker.mjs')], { stdio: ['pipe', 'pipe', 'ignore'] });
  const exited = once(child, 'exit');
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await exited;
  });
  const replies = readFrames(child.stdout, 1024 * 1024);
  const next = async () => JSON.parse((await replies.next()).value);
  assert.deepEqual(await next(), {
    type: 'hello', protocol: 1, nodeVersion: process.versions.node, coreVersion: JSON.parse(manifest).version,
  });

  const request = (id, label, value) => JSON.stringify({
    type: 'render', id, request: { kind: 'text', props: { label, value, variant: 'filled' } },
  });
  await writeFrame(child.stdin, request(1, '<First>', 'Ada & "Lin"'));
  const first = await next();
  assert.equal(first.id, 1);
  assert.equal(first.outcome, 'host');
  assert.match(first.html, /<template shadowrootmode="open"/);
  assert.match(first.html, /&lt;First&gt;/);
  assert.match(first.html, /Ada &amp; &quot;Lin&quot;/);

  await writeFrame(child.stdin, JSON.stringify({ type: 'render', id: 2, request: { kind: 'select', props: {} } }));
  assert.deepEqual(await next(), { type: 'result', id: 2, outcome: 'malformed' });
  for (const props of [
    { variant: 'filled', onclick: 'injected' },
    { variant: 'filled', disabled: 'false' },
    { variant: 'unknown' },
    { variant: 'filled', options: [] },
  ]) {
    await writeFrame(child.stdin, JSON.stringify({ type: 'render', id: 3, request: { kind: 'text', props } }));
    assert.deepEqual(await next(), { type: 'result', id: 3, outcome: 'malformed' });
  }

  await writeFrame(child.stdin, JSON.stringify({
    type: 'render', id: 4, request: {
      kind: 'text', props: { label: 'Second', value: 'other', required: true, disabled: false, variant: 'outlined' },
    },
  }));
  const second = await next();
  assert.equal(second.id, 4);
  assert.equal(second.outcome, 'host');
  assert.doesNotMatch(second.html, /First|Ada/);
  const host = /<awc-text-field[^>]*>/.exec(second.html)?.[0];
  assert.match(host, /required="true"/);
  assert.match(host, /variant="outlined"/);
  assert.doesNotMatch(host, /\bdisabled\b/);
  const checkbox = { checked: true, indeterminate: true, label: 'Send <img src=x onerror=alert(1)>', submissionValue: 'yes & "mixed"' };
  const renderCheckbox = async (id, props) => {
    await writeFrame(child.stdin, JSON.stringify({ type: 'render', id, request: { kind: 'checkbox', props } }));
    const result = await next();
    assert.equal(result.id, id);
    return result;
  };
  const attr = (node, name) => node.attrs.find(attribute => attribute.name === name)?.value;
  let firstLabel;
  for (const [id, stateProps, state, checked] of [
    [5, checkbox, 'mixed', true],
    [6, { ...checkbox, indeterminate: false }, 'checked', true],
    [7, { ...checkbox, checked: false, indeterminate: false }, 'unchecked', false],
  ]) {
    const result = await renderCheckbox(id, stateProps);
    assert.equal(result.outcome, 'host');
    const [checkboxHost, label] = parseFragment(result.html).childNodes.filter(node => node.tagName);
    assert.equal(checkboxHost.tagName, 'awc-checkbox');
    assert.equal(attr(checkboxHost, 'data-awc-browser-pending'), '');
    assert.equal(attr(checkboxHost, 'role'), undefined);
    assert.equal(attr(checkboxHost, 'tabindex'), undefined);
    assert.equal(attr(checkboxHost, 'value'), checkbox.submissionValue);
    const checkedAttr = attr(checkboxHost, 'checked');
    assert.equal(checkedAttr !== undefined && checkedAttr !== 'false', checked);
    const shadow = checkboxHost.childNodes.find(node => node.tagName === 'template');
    assert.equal(attr(shadow, 'shadowrootmode'), 'open');
    const pending = checkboxHost.childNodes.find(node => node.tagName === 'span');
    assert.equal(attr(pending, 'slot'), 'awc-browser-placeholder');
    assert.equal(attr(pending.childNodes.find(node => node.tagName === 'span'), 'data-awc-placeholder-mark'), state);
    assert.equal(label.tagName, 'label');
    assert.equal(attr(label, 'data-awc-checkbox-label'), '');
    assert.equal(attr(label, 'for'), undefined);
    assert.equal(attr(pending, 'aria-labelledby'), attr(label, 'id'));
    assert.deepEqual(label.childNodes.map(node => [node.nodeName, node.value]), [['#text', checkbox.label]]);
    assert.notEqual(attr(label, 'id'), firstLabel);
    firstLabel ??= attr(label, 'id');
  }

  for (const props of [
    { ...checkbox, checked: 'true' }, { ...checkbox, indeterminate: 1 },
    { ...checkbox, label: null }, { ...checkbox, submissionValue: { raw: 'yes' } },
    { ...checkbox, onclick: 'alert(1)' }, { ...checkbox, value: true },
  ]) assert.deepEqual(await renderCheckbox(8, props), { type: 'result', id: 8, outcome: 'malformed' });

  const unlabeled = await renderCheckbox(9, { ...checkbox, label: '' });
  assert.equal(unlabeled.outcome, 'host');
  assert.doesNotMatch(unlabeled.html, /data-awc-checkbox-label|aria-labelledby/);

  const option = {
    key: '  Beta "\r&<>\n\t 😀  ', value: 'b&', label: 'Beta <img>', icon: 'check',
    iconColor: 'primary', supportingText: 'Option help', disabled: true,
  };
  const select = {
    value: option.value, label: 'Region', placeholder: 'Choose one', variant: 'filled', density: -2,
    fullWidth: true, disabled: false, required: true, error: false, errorText: '', supportingText: 'Pick a region',
    reserveSupportingSpace: true, children: [
      option, { ...option, key: 'other', value: 'a', label: 'Alpha', icon: '', iconColor: '', supportingText: '', disabled: false },
    ],
  };
  const renderSelect = async (id, props) => {
    await writeFrame(child.stdin, JSON.stringify({ type: 'render', id, request: { kind: 'select', props } }));
    const result = await next();
    assert.equal(result.id, id);
    return result;
  };
  const selection = await renderSelect(10, select);
  assert.equal(selection.outcome, 'host');
  const [selectHost] = parseFragment(selection.html).childNodes.filter(node => node.tagName);
  assert.equal(selectHost.tagName, 'awc-select');
  assert.equal(attr(selectHost, 'value'), option.value);
  for (const name of ['options', 'children', 'aria-haspopup']) assert.equal(attr(selectHost, name), undefined);
  assert.equal(attr(selectHost, 'data-awc-browser-pending'), '');
  const selectShadow = selectHost.childNodes.find(node => node.tagName === 'template');
  assert.equal(attr(selectShadow, 'shadowrootmode'), 'open');
  const trigger = selectShadow.content.childNodes.find(node => node.tagName === 'awc-text-field');
  const triggerShadow = trigger.childNodes.find(node => node.tagName === 'template');
  function findInput(node) {
    if (node.tagName === 'input') return node;
    for (const child of node.childNodes ?? []) {
      const input = findInput(child);
      if (input) return input;
    }
  }
  assert.equal(attr(findInput(triggerShadow.content), 'value'), option.label);
  const selectReadout = selectHost.childNodes.find(node => node.tagName === 'span');
  assert.equal(attr(selectReadout, 'data-awc-placeholder-density'), '-2');
  assert.equal(selectReadout.childNodes.find(node => node.tagName === 'span' && attr(node, 'data-awc-placeholder-value') === '').childNodes[0].value, option.label);
  const options = selectHost.childNodes.filter(node => node.tagName === 'awc-select-option');
  assert.deepEqual(options.map(node => attr(node, 'data-awc-child-key')), [option.key, 'other']);
  assert.deepEqual(options.map(node => attr(node, 'value')), [option.value, 'a']);
  assert.equal(attr(options[0], 'icon-color'), 'primary');
  assert.equal(attr(options[0], 'supporting-text'), 'Option help');
  assert.equal(attr(options[0], 'disabled'), '');
  assert.equal(attr(options[1], 'disabled'), undefined);
  for (const node of options) {
    assert.equal(attr(node, 'selected'), undefined);
    assert.deepEqual(node.childNodes, []);
  }

  const smallOptions = Array.from({ length: 100 }, (_, index) => ({
    ...select.children[1], key: `key-${index}`, value: String(index), label: `Label ${index}`,
  }));
  const maximal = await renderSelect(11, { ...select, children: smallOptions });
  assert.equal(maximal.outcome, 'host');
  assert.equal(maximal.html.match(/<awc-select-option\b/g).length, 100);
  const invalidSelects = [
    { ...select, options: [] },
    { ...select, open: true },
    { ...select, children: [...smallOptions, option] },
    { ...select, children: [option, { ...option, value: 'different' }] },
    { ...select, children: [{ ...option, key: '' }] },
    { ...select, children: [{ ...option, key: 'bad\0key' }] },
    { ...select, children: [{ ...option, key: '\ud800' }] },
    { ...select, children: [{ ...option, label: 'x'.repeat(513) }] },
    { ...select, children: [{ ...option, disabled: 'false' }] },
    { ...select, children: [{ ...option, selected: true }] },
    { ...select, children: smallOptions.slice(0, 9).map(item => ({ ...item, label: '東'.repeat(450) })) },
  ];
  for (const props of invalidSelects) {
    assert.deepEqual(await renderSelect(12, props), { type: 'result', id: 12, outcome: 'malformed' });
  }
  await writeFrame(child.stdin, JSON.stringify({
    type: 'render', id: 13, request: { kind: { toString: null }, props: {} },
  }));
  assert.deepEqual(await next(), { type: 'result', id: 13, outcome: 'malformed' });
  assert.equal((await renderSelect(14, { ...select, value: 'missing' })).outcome, 'host');

  const button = { text: 'Continue <script>', variant: 'tonal', size: 'sm', density: 0, fullWidth: false, disabled: false };
  await writeFrame(child.stdin, JSON.stringify({ type: 'render', id: 15, request: { kind: 'button', props: button } }));
  const buttonReply = await next();
  assert.equal(buttonReply.outcome, 'host');
  const [buttonHost] = parseFragment(buttonReply.html).childNodes.filter(node => node.tagName);
  assert.equal(buttonHost.tagName, 'awc-button');
  assert.equal(attr(buttonHost, 'data-awc-browser-pending'), '');
  assert.equal(attr(buttonHost, 'role'), undefined);
  assert.equal(attr(buttonHost, 'tabindex'), undefined);
  assert.equal(attr(buttonHost.childNodes.find(node => node.tagName === 'template'), 'shadowrootmode'), 'open');
  const buttonReadout = buttonHost.childNodes.find(node => node.tagName === 'span');
  assert.equal(buttonReadout.childNodes[0].childNodes[0].value, button.text);
  await writeFrame(child.stdin, JSON.stringify({
    type: 'render', id: 16, request: { kind: 'button', props: { ...button, href: 'https://example.test/' } },
  }));
  assert.deepEqual(await next(), { type: 'result', id: 16, outcome: 'malformed' });

  const catalog = { kind: 'catalog', props: { tag: 'awc-card', snapshot: {
    presentation: { properties: { variant: 'outlined' }, slots: { '': 'Catalog <content>' } },
    value: null, children: [],
  } } };
  await writeFrame(child.stdin, JSON.stringify({ type: 'render', id: 17, request: catalog }));
  const catalogReply = await next();
  assert.equal(catalogReply.outcome, 'host');
  assert.match(catalogReply.html, /data-awc-catalog-pending/);
  assert.match(catalogReply.html, /Catalog &lt;content&gt;/);
  catalog.props.snapshot.presentation.properties.innerHTML = '<script>';
  await writeFrame(child.stdin, JSON.stringify({ type: 'render', id: 18, request: catalog }));
  assert.deepEqual(await next(), { type: 'result', id: 18, outcome: 'malformed' });

  for (const [key, name, memberName] of [['radio', 'receipt', 'receipt'], ['one', 'choice', '']]) {
    const radio = { kind: 'catalog', props: { tag: 'awc-radio', snapshot: {
      presentation: { name, selected: key }, value: null,
      children: [{ key, data: { instance: 'a'.repeat(32), name: memberName, value: '', density: 0,
        required: false, disabled: false, softDisabled: false, valueMissingLabel: '', attributes: {} } }],
    } } };
    await writeFrame(child.stdin, JSON.stringify({ type: 'render', id: 19, request: radio }));
    const reply = await next();
    assert.equal(reply.outcome, 'host');
    assert.match(reply.html, /<template shadowrootmode="open"/);
    const host = parseFragment(reply.html).childNodes.find(node => node.tagName === 'awc-radio');
    assert.equal(attr(host, 'name'), name);
    assert.equal(attr(host, 'data-awc-child-key'), key);
    assert.equal(attr(host, 'aria-checked'), 'true');
  }

  child.stdin.end();
  assert.deepEqual(await exited, [0, null]);
});
