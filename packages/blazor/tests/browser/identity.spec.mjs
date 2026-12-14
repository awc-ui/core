import assert from 'node:assert/strict';
import { scenario, engines } from './scenario.mjs';

const modes = [
  { mode: 'server', route: 'server', runtime: 'Server' },
  { mode: 'wasm', route: 'wasm', runtime: 'WebAssembly' },
  { mode: 'auto-cold', route: 'auto', runtime: 'Server' },
  { mode: 'auto-warm', route: 'auto', runtime: 'WebAssembly' },
];
for (const { mode, route, runtime } of modes) {
  for (const variant of ['stable', 'deferred', 'interactive-only', ...(['wasm','auto-warm'].includes(mode) ? ['many'] : [])]) {
    scenario(`identity ${mode} ${variant}`, engines, async ({ browser, browserName }, testInfo) => {
      const context = await browser.newContext();
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      try {
        if (mode === 'auto-warm') {
          await page.goto('/identity/wasm');
          await page.waitForFunction(() => document.querySelector('[data-identity-lab][data-interactive="true"][data-renderer="WebAssembly"]'), null, {timeout:120000});
        }
        if (mode === 'auto-cold') await page.route('**/_framework/**', async r => {
          const path = new URL(r.request().url()).pathname;
          if (path.endsWith('.wasm') || /\/dotnet[^/]*\.js$/.test(path)) await new Promise(resolve => setTimeout(resolve,2000));
          await r.continue();
        });
        await page.addInitScript(() => {
          const capture = () => {
            if (document.readyState !== 'interactive') return;
            window.__identityPre = [...document.querySelectorAll('[data-truth]')].map(span => ({
              truth: span.dataset.truth, source: span.dataset.keySource, path: span.dataset.memberPath,
              id: span.querySelector('awc-shell')?.dataset.awcId,
              kind: span.querySelector('awc-shell')?.dataset.awcKind,
              mode: span.querySelector('awc-shell')?.dataset.awcMode,
            }));
          };
          document.addEventListener('readystatechange', capture);
        });
        const response = await page.goto(`/identity/${route}?case=${variant}`);
        const html = await response.text();
        await page.waitForFunction(() => document.querySelector('[data-identity-lab][data-interactive="true"]'), null, {timeout:120000});
        await page.waitForFunction(() => {
          try { return JSON.parse(document.querySelector('[data-identity-log]').textContent).some(e => Object.hasOwn(e.Arguments,'flagged')); } catch { return false; }
        }, null, { timeout:15000 });
        const result = await page.evaluate(() => ({
          pre: window.__identityPre,
          active: [...document.querySelectorAll('[data-truth]')].map(span => ({truth:span.dataset.truth,source:span.dataset.keySource,path:span.dataset.memberPath,
            id:span.querySelector('awc-shell')?.dataset.awcId,kind:span.querySelector('awc-shell')?.dataset.awcKind,mode:span.querySelector('awc-shell')?.dataset.awcMode})),
          runtime:document.querySelector('[data-identity-lab]').dataset.renderer,
          logs:JSON.parse(document.querySelector('[data-identity-log]').textContent),
        }));
        Object.assign(result,{mode,variant,browser:browserName,errors});
        const warnings=result.logs.filter(e=>e.Arguments.reason).map(e=>e.Arguments);
        const flagged=c=>warnings.some(w=>w.keySource===c.source && (c.source!=='memberPath'||w.memberPath===c.path));
        const before=new Map(result.pre.map(c=>[c.truth,c.id]));
        const oldIds=new Set(before.values());
        result.counts={restored:0,swapped:0,fresh:0,reported:0,falsePositive:0};
        for(const c of result.active) {
          const restored=before.get(c.truth)===c.id;
          result.counts[restored?'restored':oldIds.has(c.id)?'swapped':'fresh']++;
          if(flagged(c)) {result.counts.reported++; if(restored)result.counts.falsePositive++;}
        }
        if(variant==='many') {
          const match=html.match(/<!--Blazor-WebAssembly-Component-State:([^]*?)-->/);
          assert.ok(match,'WebAssembly persisted state comment');
          const state=JSON.parse(Buffer.from(match[1],'base64').toString('utf8'));
          const bytes=Buffer.from(state['awc:control-identity:webassembly'],'base64');
          const map=JSON.parse(bytes.toString('utf8'));
          result.persistence={bytes:bytes.length,keys:map.keys.length,entries:map.entries.length,bound:42*map.entries.length+19*map.keys.length+30};
          assert.deepEqual(Object.keys(map),['v','keys','entries']);assert.equal(map.v,1);
          assert.equal(map.entries.length,203);assert.equal(map.keys.length,4);
          assert.equal(new Set(map.keys).size,4);
          assert.equal(result.pre.length,203);assert.equal(result.active.length,203);
          assert.equal(new Set(map.entries.map(e=>e[1])).size,203);
          assert.deepEqual(map.entries.map(e=>e[1]).sort(),result.pre.map(c=>c.id).sort());
          assert.ok(result.active.every(c=>before.get(c.truth)===c.id));
          assert.deepEqual(map.keys.map((_,i)=>map.entries.filter(e=>e[0]===i).length).sort((a,b)=>a-b),[1,1,1,200]);
          assert.ok(map.keys.every(k=>/^[0-9a-f]{16}$/.test(k)));
          assert.ok(map.entries.every(e=>e.length===2&&Number.isInteger(e[0])&&e[0]>=0&&e[0]<map.keys.length&&/^[0-9a-f]{32}$/.test(e[1])));
          assert.ok(bytes.length<=result.persistence.bound);
        }
        await testInfo.attach(`identity-${mode}-${variant}-${browserName}.json`,{body:JSON.stringify(result,null,2),contentType:'application/json'});
        assert.equal(result.runtime,runtime);
        for(const pass of [result.pre,result.active]) {
          assert.ok(pass.every(c=>c.kind==='awc-text-field'&&c.mode==='shell'));
          assert.ok(pass.every(c=>/^[0-9a-f]{32}$/.test(c.id)));assert.equal(new Set(pass.map(c=>c.id)).size,pass.length);
        }
        const closed=result.logs.find(e=>Object.hasOwn(e.Arguments,'flagged')).Arguments;
        if(variant==='stable') {
          assert.equal(result.pre.length,28);assert.equal(result.active.length,28);assert.equal(result.counts.restored,28);
          assert.deepEqual([closed.persisted,closed.claimed,closed.flagged],[28,28,0]);
          assert.ok(result.logs.every(e=>e.Level!=='Warning'));
        } else if(variant!=='many') {
          assert.ok(result.active.every(c=>before.get(c.truth)===c.id || flagged(c)),JSON.stringify(result.counts));
        }
        assert.deepEqual(errors,[]);
      } finally { await context.close(); }
    });
  }
}
