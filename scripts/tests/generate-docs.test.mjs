import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { dynamicComponentParts } from '../component-parts.mjs';

// Exercise the real parser and its helpers without importing the generator's
// file-writing main(), following app-security.test.mjs's source-extraction pattern.
const generatorUrl = new URL('../generate-docs.mjs', import.meta.url);
const source = readFileSync(generatorUrl, 'utf8');
const start = source.indexOf('function collapseMultilineProps(');
const end = source.indexOf('\nfunction parseCss(', start);
const camelStart = source.indexOf('function camelToKebab(');
const camelEnd = source.indexOf('\n}', camelStart);
assert.ok(start >= 0 && end > start && camelStart >= 0 && camelEnd > camelStart, 'parser extraction anchors');
const parseTsx = runInNewContext(`${source.slice(start, end)}\n${source.slice(camelStart, camelEnd + 2)}\nparseTsx;`, {
  ROOT: fileURLToPath(new URL('../../', import.meta.url)),
  join, readFileSync, readdirSync, dynamicComponentParts,
}, { filename: fileURLToPath(generatorUrl), timeout: 1000 });
// Normalize VM-realm prototypes for strict structural assertions.
const parse = input => structuredClone(parseTsx(input));
const attributes = component => Object.fromEntries(component.props.map(prop => [prop.name, prop.attribute]));

test('parseTsx publishes source import aliases as public prop and event types', () => {
  const component = parse(`
import type { MdChartSeries as MdChartSeriesData } from './types';
import { type MdChartAxisValue as AxisLabel } from './types';
@Component({ tag: 'md-fixture', shadow: true })
export class Fixture {
  @Prop() series: MdChartSeriesData[] = [];
  @Prop() label?: AxisLabel;
  @Event() pointChange!: EventEmitter<{ label: AxisLabel; series: MdChartSeriesData[] }>;
}`);
  assert.deepEqual(component.props.map(({ name, type }) => [name, type]), [
    ['series', 'MdChartSeries[]'], ['label', 'MdChartAxisValue'],
  ]);
  assert.deepEqual(component.events, [{
    name: 'pointChange', detail: '{ label: MdChartAxisValue; series: MdChartSeries[] }',
  }]);
});

test('parseTsx keeps attribute:null property-only even for primitives and deserialized structured data', () => {
  const component = parse(`
@Component({ tag: 'md-fixture', shadow: true })
export class Fixture {
  @Prop({ attribute: null }) privateLabel: string = '';
  @Prop({ attribute: null }) privateData: Point[] = [];
  @Prop() visibleLabel: string = '';
  @AttrDeserialize('privateData')
  deserialize(value: string) { return JSON.parse(value); }
}`);
  assert.deepEqual(attributes(component), { privateLabel: '', privateData: '', visibleLabel: 'visible-label' });
});

test('parseTsx exposes structured attributes only for declared deserializer properties or explicit aliases', () => {
  const component = parse(`
@Component({ tag: 'md-fixture', shadow: true })
export class Fixture {
  @Prop() pointData: Point[] = [];
  @Prop() range?: Point[];
  @Prop({ attribute: 'points-wire' }) explicitData: Point[] = [];
  @Prop() propertyData: Point[] = [];
  @AttrDeserialize('pointData') @AttrDeserialize("range") @AttrDeserialize('explicitData')
  deserialize(value: string) { return JSON.parse(value); }
}`);
  assert.deepEqual(attributes(component), {
    pointData: 'point-data', range: 'range', explicitData: 'points-wire', propertyData: '',
  });
});

test('parseTsx merges named JSDoc slots with literal slots without duplicates or phantom defaults', () => {
  const component = parse(`
/**
 * @slot header - Heading content.
 * @slot leading-icon - Icon supplied through a render helper.
 * @slot leading-icon - Repeated declaration.
 * @slot - Default content.
 * @slotty phantom - Not a slot declaration.
 */
@Component({ tag: 'md-fixture', shadow: true })
export class Fixture {
  render() { return <Host><slot /><slot name="header" /></Host>; }
}`);
  assert.deepEqual(component.slots.map(slot => slot.name), ['(default)', 'header', 'leading-icon']);
  assert.equal(component.slots.find(slot => slot.name === 'leading-icon').description, 'Icon supplied through a render helper.');
});

test('parseTsx does not invent a slot from a bare @slot - description declaration', () => {
  const component = parse(`
/**
 * @slot - Panel content.
 */
@Component({ tag: 'md-fixture', shadow: true })
export class Fixture {
  render() { return <Host />; }
}`);
  assert.deepEqual(component.slots, []);
});
