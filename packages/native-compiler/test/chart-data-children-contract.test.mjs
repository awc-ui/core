import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import ts from 'typescript';
import {repositoryRoot} from '../src/compiler.mjs';
import {analyzeSource} from '../src/analyze.mjs';
const read=file=>readFile(join(repositoryRoot,file),'utf8');
const json=async file=>JSON.parse(await read(file));
const expected={
 'awc-pie-slice':['label','value','color','selected','radius','sliceId','sliceHidden','childSlices'].sort(),
 'awc-sparkline-point':['value','label'].sort(),
};
test('pie descriptor maps every existing datum field and point descriptor keeps gap/label defaults',async()=>{
 const source=await read('packages/core/src/components/awc-pie-chart/awc-pie-chart.types.ts');
 const file=ts.createSourceFile('types.ts',source,ts.ScriptTarget.Latest,true);
 const type=file.statements.find(node=>ts.isInterfaceDeclaration(node)&&node.name.text==='MdPieDatum');
 const aliases={id:'sliceId',hidden:'sliceHidden',children:'childSlices'};
 assert.deepEqual(type.members.map(member=>aliases[member.name.getText(file)]??member.name.getText(file)).sort(),expected['awc-pie-slice']);
 for(const [tag,names] of Object.entries(expected)){
  const path=`packages/core/src/components/${tag}/${tag}.tsx`;const component=analyzeSource(await read(path),path);
  assert.deepEqual(component.properties.map(p=>p.name).sort(),names);
  const defaults=Object.fromEntries(component.properties.filter(p=>Object.hasOwn(p,'defaultValue')).map(p=>[p.name,p.defaultValue]));
  assert.deepEqual(defaults,tag==='awc-pie-slice'?{label:'',value:0}:{value:null});
  assert.deepEqual(component.events,[]);assert.deepEqual(component.methods,[]);
 }
});
test('CEM docs catalogs IR and both native policies agree on each new descriptor',async()=>{
 const manifest=await json('packages/core/custom-elements.json');const catalog=await json('packages/native-compiler/generated/catalog.json');
 for(const[tag,names]of Object.entries(expected)){
  const declaration=manifest.modules.flatMap(m=>m.declarations??[]).find(d=>d.tagName===tag);
  assert.deepEqual(declaration.members.filter(m=>m.kind==='field'&&m.privacy==='public').map(m=>m.name).sort(),names);
  const docs=await json(`apps/docs/src/data/components/${tag.replace(/^awc-/,'')}.json`);assert.deepEqual(docs.props.map(p=>p.name).sort(),names);
  const component=catalog.components.find(c=>c.tag===tag);assert.deepEqual(component.properties.map(p=>p.name).sort(),names);
  for(const platform of ['ios','android']){assert.deepEqual([...component.support[platform].properties].sort(),names);assert.deepEqual(component.support[platform].unsupportedProperties,[]);}
  assert.deepEqual((await json(`packages/native-compiler/generated/ir/${tag}.json`)).properties,component.properties);
 }
 for(const tag of ['awc-pie-chart','awc-sparkline','awc-pie-slice']){
  const component=catalog.components.find(c=>c.tag===tag);assert.ok(component.slots.some(s=>s.name===''),tag);
  for(const platform of ['ios','android'])assert.ok(component.support[platform].slots.includes(''),`${platform} ${tag}`);
 }
});
test('generated native descriptor wrappers delegate to the generic composition adapters',async()=>{
 const kotlin=await read('packages/native-android/src/main/java/dev/awc/nativeui/generated/Components.kt');
 const swift=await read('packages/native-ios/Sources/AWCUI/Generated/Components.swift');
 for(const name of ['PieSlice','SparklinePoint']){
  assert.match(kotlin,new RegExp(`class AWC${name}Properties`));assert.match(kotlin,new RegExp(`fun AWC${name}\\(`));
  assert.match(swift,new RegExp(`struct AWC${name}Properties`));assert.match(swift,new RegExp(`struct AWC${name}: View`));
 }
});
