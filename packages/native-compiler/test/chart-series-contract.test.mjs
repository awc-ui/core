import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import ts from 'typescript';
import {repositoryRoot} from '../src/compiler.mjs';
import {analyzeSource} from '../src/analyze.mjs';

const read = file => readFile(join(repositoryRoot, file), 'utf8');
const json = async file => JSON.parse(await read(file));
const alias = name => ({id:'seriesId',hidden:'seriesHidden'})[name] ?? name;

async function contract() {
  const types = ts.createSourceFile('types.ts', await read('packages/core/src/utils/charts/types.ts'), ts.ScriptTarget.Latest, true);
  const series = types.statements.find(node => ts.isInterfaceDeclaration(node) && node.name.text === 'MdChartSeries');
  const names = series.members.map(member => alias(member.name.getText(types))).sort();
  const source = await read('packages/core/src/components/awc-chart-series/awc-chart-series.tsx');
  return {names, component:analyzeSource(source,'packages/core/src/components/awc-chart-series/awc-chart-series.tsx')};
}

test('declarative series exposes every array field while preserving standard DOM id/hidden and inherited defaults', async () => {
  const {names, component} = await contract();
  assert.equal(names.length,24);
  assert.deepEqual(component.properties.map(p=>p.name).sort(),names);
  assert.equal(component.properties.find(p=>p.name==='seriesId').attribute,'series-id');
  assert.equal(component.properties.find(p=>p.name==='seriesHidden').attribute,'series-hidden');
  assert.deepEqual(component.properties.filter(p=>Object.hasOwn(p,'defaultValue')).map(p=>[p.name,p.defaultValue]),[['data',[]]]);
  assert.deepEqual(component.events,[]); assert.deepEqual(component.methods,[]); assert.deepEqual(component.slots,[]);
});

test('source CEM, documentation, retained native catalog and both adapters agree on all24 descriptor properties', async () => {
  const {names} = await contract();
  const manifest = await json('packages/core/custom-elements.json');
  const declaration = manifest.modules.flatMap(m=>m.declarations??[]).find(d=>d.tagName==='awc-chart-series');
  assert.deepEqual(declaration.members.filter(m=>m.kind==='field').map(m=>m.name).sort(),names);
  const docs = await json('apps/docs/src/data/components/chart-series.json');
  assert.deepEqual(docs.props.map(p=>p.name).sort(),names); assert.equal(docs.subComponentOf,'awc-line-chart');
  const catalog = await json('packages/native-compiler/generated/catalog.json');
  const component = catalog.components.find(c=>c.tag==='awc-chart-series');
  assert.deepEqual(component.properties.map(p=>p.name).sort(),names);
  for(const platform of ['ios','android']) {
    assert.deepEqual([...component.support[platform].properties].sort(),names);
    assert.deepEqual(component.support[platform].unsupportedProperties,[]);
  }
  const ir = await json('packages/native-compiler/generated/ir/awc-chart-series.json');
  assert.deepEqual(ir.properties,component.properties);
});

test('generated declarations keep legacy array types separate from the new component namespace', async () => {
  const source = await read('packages/core/src/components.d.ts');
  assert.match(source,/MdChartSeries as MdChartSeriesData/);
  // Stencil names the element interface from the tag (awc-chart-series -> AwcChartSeries).
  assert.match(source,/interface AwcChartSeries\s*\{/);
  assert.match(source,/"awc-chart-series": HTMLAwcChartSeriesElement/);
  assert.equal((source.match(/"series": MdChartSeriesData\[\]/g)??[]).length,2);
  assert.match(await read('packages/core/src/index.ts'),/\bMdChartSeries,/);
  assert.match(await read('packages/react/src/components.ts'),/export \* from ['"]\.\/components\/AwcChartSeries\.js['"]/);
  for(const file of ['packages/react/src/components/AwcChartSeries.ts','packages/react/src/components.server.ts','packages/vue/lib/components.ts']) {
    assert.match(await read(file),/export const AwcChartSeries\b/,file);
  }
  assert.match(await read('packages/angular/src/directives/proxies.ts'),/export class AwcChartSeries\b/);
});
