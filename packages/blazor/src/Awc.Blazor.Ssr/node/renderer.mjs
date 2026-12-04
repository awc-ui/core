import { renderToString } from '@awc-ui/core/hydrate';
import { renderValidatedControl, validateRequest } from './renderer-core.mjs';

import { encodeSsrAttributes, escapeSsrAttribute } from '@awc-ui/core/ssr/attributes';
import { renderCatalog, validateCatalogRequest } from './catalog-renderer.mjs';

export { validateRequest };

export async function renderControl(request) {
  if (request?.kind === 'catalog') {
    const tree = validateCatalogRequest(request);
    if (!tree) throw new TypeError('Invalid catalog prerender snapshot');
    return renderCatalog(renderToString, encodeSsrAttributes, escapeSsrAttribute, tree);
  }
  return renderValidatedControl(renderToString, validateRequest(request));
}
