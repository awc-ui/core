import type { APIRoute, GetStaticPaths } from 'astro';
import { codeToHtml } from 'shiki';
import samples from '../../data/home-samples.json';
import { platforms } from '../../data/home-platforms';

// Keep all other components off the initial wire. Astro emits one static resource
// per component. Switching languages after choosing a component is local.
export const getStaticPaths = (() => samples.filter(s => s.tag !== 'awc-button').map(sample => ({
  params: { tag: sample.tag }, props: { sample },
}))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const { sample } = props as { sample: (typeof samples)[number] };
  const { html, props: properties, mode, code, name, tag, parent } = sample;
  const source = Object.fromEntries(await Promise.all(platforms.map(async ({ id, language }) => [
    id, await codeToHtml(code[id], {
      lang: language, themes: { dark: 'github-dark', light: 'github-light' }, defaultColor: false,
    }),
  ])));
  return Response.json({ html, properties, mode, source, name, tag, parent });
};
