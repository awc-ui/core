// Loads stencil-output-target.ts the way Stencil's config loader does:
// typescript.transpileModule to CommonJS (ES2017, esModuleInterop), then require.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const targetSource = fileURLToPath(new URL('../../stencil-output-target.ts', import.meta.url));

export function transpileTarget() {
  return ts.transpileModule(readFileSync(targetSource, 'utf8'), {
    fileName: targetSource,
    reportDiagnostics: true,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      moduleResolution: ts.ModuleResolutionKind.NodeJs,
      esModuleInterop: true,
      target: ts.ScriptTarget.ES2017,
      allowJs: true,
    },
  });
}

export function loadTarget() {
  const { outputText } = transpileTarget();
  const dir = mkdtempSync(join(tmpdir(), 'awc-blazor-target-'));
  try {
    const file = join(dir, 'stencil-output-target.cjs');
    writeFileSync(file, outputText);
    return createRequire(import.meta.url)(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
