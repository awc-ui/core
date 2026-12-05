import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { fixturesRoot, loadModules } from './support/bundle.mjs';
const { isControlId } = await loadModules(['./client/src/protocol/codec.ts']);
for(const file of readdirSync(join(fixturesRoot,'dom')).filter(name=>name.endsWith('.html'))) {
  test(`AD-23 identity DOM: ${file}`,()=>{
    const dom=new JSDOM(readFileSync(join(fixturesRoot,'dom',file),'utf8'));
    try {
      const shells=dom.window.document.querySelectorAll('awc-shell');assert.equal(shells.length,1);
      const shell=shells[0];assert.ok(isControlId(shell.dataset.awcId));assert.equal(shell.dataset.awcMode,'shell');
      const attachId = shell.getAttribute('data-awc-attach');
      if (file.endsWith('.interactive.html')) {
        assert.ok(isControlId(attachId));
        assert.notEqual(attachId, shell.dataset.awcId);
      } else assert.equal(attachId, null);
      assert.equal([...shell.children].filter(child=>child.localName===shell.dataset.awcKind).length,1);
    } finally {dom.window.close();}
  });
}
