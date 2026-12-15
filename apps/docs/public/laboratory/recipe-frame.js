import { applyStudioTheme, computeStudioTheme, loadStudioTheme } from './studio-theme.js';

const root = document.querySelector('#recipe');
const slug = new URLSearchParams(location.search).get('recipe');
const syncTheme = () => applyStudioTheme(computeStudioTheme(loadStudioTheme()));
syncTheme();
window.addEventListener('storage', syncTheme);

try {
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error('Invalid recipe name');
  const recipe = await import(`./recipes/${slug}.js`);
  root.innerHTML = recipe.html;
  const components = [...root.querySelectorAll('*')].filter(el => el.localName.startsWith('awc-'));
  await Promise.all(components.map(el => customElements.whenDefined(el.localName)));
  await Promise.all(components.map(el => el.componentOnReady?.()));
  recipe.setup(root);
} catch (error) {
  console.error('Unable to render the selected recipe', error);
  root.setAttribute('role', 'alert');
  root.textContent = 'This preview could not load. Use Reset recipe to try again.';
}
