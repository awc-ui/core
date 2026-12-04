const blazorAsset = /\/_framework\/blazor\.web(?:\.[^/.]+)?\.js$/;

export async function gateBlazor(page) {
  const original = "awcDraftOriginal";
  await page.route(url => blazorAsset.test(url.pathname) && !url.searchParams.has(original), async route => {
    const url = new URL(route.request().url());
    url.searchParams.set(original, "1");
    // Complete the parser-blocking script request so the deferred MdHead
    // module can run. Later execute the actual, unchanged classic script.
    await route.fulfill({
      contentType: 'text/javascript',
      body: `window.awcStartBlazor = () => {
        const script = document.createElement('script');
        script.src = ${JSON.stringify(url.href)};
        document.head.append(script);
      };`,
    });
  });
}
