import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function readExpectedVersion() {
  const published = process.env.AWC_BLAZOR_PUBLISHED_DIR;
  if (published) {
    // The host's dependency manifest records the restored version independently of served URLs and metadata.
    const manifest = resolve(published, 'Awc.Blazor.Prototype.deps.json');
    const { libraries } = JSON.parse(readFileSync(manifest, 'utf8'));
    const matches = Object.keys(libraries).filter(key => key.startsWith('AWCUI.Blazor/'));
    if (matches.length !== 1) throw new Error(`Expected one AWCUI.Blazor dependency in ${manifest}.`);
    return matches[0].slice('AWCUI.Blazor/'.length);
  }

  const props = readFileSync(new URL('../../Directory.Build.props', import.meta.url), 'utf8');
  return /<Version>\s*([^<]*?)\s*<\/Version>/.exec(props)?.[1];
}

export const expectedPackageVersion = readExpectedVersion();
if (!expectedPackageVersion || !/^[0-9][0-9a-z.+-]*$/i.test(expectedPackageVersion)) {
  throw new Error('Could not resolve an AWCUI.Blazor package version for the laboratory.');
}
