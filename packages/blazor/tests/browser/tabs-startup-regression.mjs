// Delay only the real .NET application assembly response, beyond the ordinary 5s component
// assertion budget. The browser still executes the published response unchanged.
export async function delayTabsWasmStartup(page) {
  const deliveries = [];
  await page.route(/\/_framework\/Awc\.Blazor\.Prototype\.Client(?:\.[^/]+)?\.wasm(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const started = performance.now();
    await new Promise(resolve => setTimeout(resolve, 6_000));
    await route.fulfill({ response });
    deliveries.push({ url: route.request().url(), heldMs: performance.now() - started });
  });
  return {
    deliveries,
    // Drain routed requests before the page/context closes, including failed assertions.
    dispose: () => page.unrouteAll({ behavior: 'wait' }),
  };
}
