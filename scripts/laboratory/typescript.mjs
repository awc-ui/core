// Reuse the compiler's declared TypeScript dependency under pnpm's strict resolution.
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../packages/native-compiler/package.json', import.meta.url));
export default require('typescript');
