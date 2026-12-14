import { CORE_TAG_SUFFIXES } from '../../ssr/core-tags-internal.mjs';
export { CORE_TAGS, CORE_TAG_SUFFIXES } from '../../ssr/core-tags-internal.mjs';

/** The 1.x spellings. None may be registered, declared or rendered by Core. */
export const LEGACY_TAGS = Object.freeze(CORE_TAG_SUFFIXES.map((suffix) => `md-${suffix}`));
