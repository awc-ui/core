import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { join, relative, sep } from "node:path";
import { chromium } from "@playwright/test";
import ts from "typescript";

// Use the compiler installed with Astro, without booting the complete docs site.
const astroRequire = createRequire(
  realpathSync(new URL("../node_modules/astro/package.json", import.meta.url)),
);
const { parse, transform } = await import(
  astroRequire.resolve("@astrojs/compiler-rs")
);
const { experimental_AstroContainer: AstroContainer } = await import(
  astroRequire.resolve("astro/container")
);
const runtime = pathToFileURL(
  astroRequire.resolve("astro/compiler-runtime"),
).href;
const runtimeDir = [
  fileURLToPath(new URL("../public/awc-runtime/md3/", import.meta.url)),
  fileURLToPath(new URL("../../../packages/core/dist/md3/", import.meta.url)),
].find((directory) => existsSync(join(directory, "md3.esm.js")));
const source = readFileSync(
  new URL("../src/components/WaitlistForm.astro", import.meta.url),
  "utf8",
);
// Remove the component's hoisted controller using Astro's syntax tree. The real
// controller is loaded separately in the browser harness below.
const parsed = parse(source);
assert.deepEqual(
  parsed.diagnostics.filter((diagnostic) => diagnostic.severity === "error"),
  [],
);
const clientScripts = parsed.ast.body.filter(
  (node) =>
    node.type === "JSXElement" &&
    node.openingElement.name.name?.toLowerCase() === "script",
);
assert.equal(clientScripts.length, 1, "the form has one hoisted controller");
const templateSource = clientScripts.reduceRight(
  (template, node) => template.slice(0, node.start) + template.slice(node.end),
  source,
);
const proSource = readFileSync(
  new URL("../src/components/ProTierSection.astro", import.meta.url),
  "utf8",
);
const controller = ts.transpileModule(
  readFileSync(new URL("../src/scripts/waitlist.ts", import.meta.url), "utf8"),
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  },
).outputText;
const consentController = ts.transpileModule(
  readFileSync(new URL("../src/scripts/advertising-consent.ts", import.meta.url), "utf8"),
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } },
).outputText;
const moduleUrl = (code) =>
  `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;

function compile(source, filename) {
  const result = transform(source, {
    filename,
    internalURL: runtime,
    resultScopedSlot: true,
    resolvePath: (specifier) => specifier,
  });
  assert.deepEqual(
    result.diagnostics.filter((diagnostic) => diagnostic.severity === "error"),
    [],
  );
  // Vite ordinarily handles these extracted styles; insert the same CSS below.
  return {
    ...result,
    code: ts.transpileModule(
      result.code.replace(
        /^import "[^\n"]+\?astro&type=style[^\n"]+";$/gm,
        "",
      ),
      {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
        },
      },
    ).outputText,
  };
}

async function render(flag, sitekey, fullSection = false, options = {}) {
  const env = {
    DEV: false,
    PROD: false,
    PUBLIC_WAITLIST_ENABLED: flag,
    PUBLIC_TURNSTILE_SITE_KEY: sitekey,
    ...options.env,
  };
  const component = compile(
    templateSource.replace(
      /import\.meta\.env\.([A-Z0-9_]+)/g,
      (_match, key) => JSON.stringify(env[key]) ?? "undefined",
    ),
    "WaitlistForm.astro",
  );
  let code = component.code;
  let css = component.css.join("\n");
  if (fullSection) {
    const section = compile(
      proSource
        .replace(
          'import WaitlistForm from "./WaitlistForm.astro";',
          `import WaitlistForm from ${JSON.stringify(moduleUrl(code))};`,
        )
        .replace(
          'import stats from "../data/stats.json";',
          `const stats = ${readFileSync(new URL("../src/data/stats.json", import.meta.url), "utf8")};`,
        ),
      "ProTierSection.astro",
    );
    code = section.code;
    css += section.css.join("\n");
  }
  const { default: compiled } = await import(moduleUrl(code));
  const container = await AstroContainer.create();
  const html = await container.renderToString(compiled, {
    props: fullSection ? {} : options.props,
  });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>
    html{font-family:sans-serif}body{margin:0}*{box-sizing:border-box}${css}
  </style></head><body>${html}</body></html>`;
}

const turnstileStub = `
  window.__turnstile = {
    resets: 0, removes: 0, renders: 0, readyCalls: 0,
    async: document.currentScript?.async === true,
    defer: document.currentScript?.defer === true,
  };
  window.turnstile = {
    ready(callback) {
      window.__turnstile.readyCalls++;
      // The real API rejects ready() after async/defer script loading. Keeping
      // this behavior in every fixture prevents a permissive stub hiding it.
      if (window.__turnstile.async || window.__turnstile.defer) {
        throw new Error('[Cloudflare Turnstile] Remove async/defer before using ready().');
      }
      callback();
    },
    render(container, options) {
      window.__turnstile.renders++;
      window.__turnstile.options = options;
      container.innerHTML = '<div style="width:150px;height:140px;border:1px solid">Security check</div>';
      return 'widget-1';
    },
    reset() { window.__turnstile.resets++; },
    remove() { window.__turnstile.removes++; },
  };
`;
let browser;
let enabledHtml;
before(async () => {
  enabledHtml = await render("true", "test-public-key");
  browser = await chromium.launch({ headless: true });
});
after(async () => {
  await browser?.close();
});

async function harness(t, behavior = {}) {
  const context = await browser.newContext({
    viewport: behavior.viewport ?? { width: 1000, height: 1100 },
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5_000);
  const calls = [];
  const scripts = [];
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  let markup = behavior.markup ?? enabledHtml;
  if (behavior.awcRuntime && runtimeDir) {
    markup = markup.replace(
      "</head>",
      '<link rel="stylesheet" href="/awc-runtime/md3/md3.css"><script type="module" src="/awc-runtime/md3/md3.esm.js"></script></head>',
    );
  }
  if (behavior.consent) {
    const source = readFileSync(new URL("../src/components/GoogleTag.astro", import.meta.url), "utf8");
    const scripts = parse(source).ast.body.filter((node) => node.type === "JSXElement" && node.openingElement.name.name?.toLowerCase() === "script");
    const template = scripts.reduceRight((source, node) => source.slice(0, node.start) + source.slice(node.end), source);
    const env = { PROD: true, CONTEXT: "production", PUBLIC_META_MEASUREMENT_ENABLED: "true" };
    const component = compile(template.replace(/import\.meta\.env\.([A-Z0-9_]+)/g,
      (_match, key) => JSON.stringify(env[key]) ?? "undefined"), "GoogleTag.astro");
    const { default: compiled } = await import(moduleUrl(component.code));
    const container = await AstroContainer.create();
    const head = await container.renderToString(compiled);
    markup = markup.replace("</head>", `${head}<style>${component.css.join("\n")}</style></head>`);
  }
  const held = [];
  const release = () => held.splice(0).forEach((resolve) => resolve());
  t.after(async () => {
    release();
    await context.close();
  });
  await context.addCookies([
    {
      name: "unrelated-cookie",
      value: "not-for-waitlist",
      domain: "awc-ui.dev",
      path: "/",
    },
  ]);
  // No request reaches the real site, Cloudflare, or the signup endpoint.
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === "https://awc-ui.dev" && url.pathname.startsWith("/awc-runtime/md3/")) {
      if (!runtimeDir) {
        await route.abort("failed");
        return;
      }
      const requested = decodeURIComponent(url.pathname.slice("/awc-runtime/md3/".length));
      const file = join(runtimeDir, requested);
      const rel = relative(runtimeDir, file);
      if (rel.startsWith(`..${sep}`) || rel === ".." || !existsSync(file)) {
        await route.abort("failed");
        return;
      }
      const extension = file.slice(file.lastIndexOf(".") + 1);
      const contentType = extension === "js" ? "application/javascript"
        : extension === "css" ? "text/css"
          : extension === "wasm" ? "application/wasm"
            : extension === "svg" ? "image/svg+xml" : "application/octet-stream";
      await route.fulfill({ contentType, body: readFileSync(file) });
      return;
    }
    if (
      request.url() ===
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
    ) {
      scripts.push(request);
      if (behavior.loaderFail) {
        behavior.loaderFail = false;
        await route.abort("failed");
        return;
      }
      if (behavior.loaderStall)
        await new Promise((resolve) => held.push(resolve));
      try {
        await route.fulfill({
          contentType: "application/javascript",
          body: turnstileStub,
        });
      } catch {
        /* Aborted load. */
      }
      return;
    }
    if (request.url() === "https://awc-ui.dev/api/waitlist") {
      calls.push(request);
      if (behavior.networkFail) {
        await route.abort("failed");
        return;
      }
      if (behavior.stall) await new Promise((resolve) => held.push(resolve));
      const body = behavior.response ?? { ok: true };
      try {
        await route.fulfill({
          status: behavior.status ?? 200,
          contentType: "application/json",
          body: typeof body === "string" ? body : JSON.stringify(body),
        });
      } catch {
        /* The timeout/cleanup tests intentionally abort requests. */
      }
      return;
    }
    if (request.url() === "https://awc-ui.dev/") {
      await route.fulfill({
        contentType: "text/html",
        body: markup,
      });
      return;
    }
    await route.abort("blockedbyclient");
  });
  await page.goto("https://awc-ui.dev/");
  if (behavior.consent) {
    await page.addScriptTag({ type: "module", content: `${consentController}\ninitializeAdvertisingConsent();` });
    await page.waitForFunction(() => Boolean(window.awcAdvertising));
  }
  if (behavior.clock) await page.clock.install();
  if (!behavior.noScript) {
    await page.addScriptTag({
      type: "module",
      content: `${controller}\nwindow.__waitlist = { initializeWaitlists, disposeWaitlists }; initializeWaitlists();`,
    });
    await page.waitForFunction(() => Boolean(window.__waitlist));
  }
  return { page, calls, scripts, pageErrors, release };
}

async function verify(page, token = "fresh-token") {
  await page.waitForFunction(() => Boolean(window.__turnstile?.options));
  await page.evaluate(
    (value) => window.__turnstile.options.callback(value),
    token,
  );
}
async function submit(page) {
  await page
    .getByLabel("Email address", { exact: true })
    .fill("person@example.com");
  await page
    .getByRole("button", { name: "Join the waitlist", exact: true })
    .click();
}
const outcome = (page, state) =>
  page.waitForFunction(
    (value) =>
      document.querySelector("[data-waitlist-status]").dataset.state === value,
    state,
  );
const countResets = (page) => page.evaluate(() => window.__turnstile.resets);

test("signup fails closed for disabled, missing, and blank public configuration", async (t) => {
  for (const [flag, sitekey] of [
    [undefined, undefined],
    ["false", "key"],
    ["TRUE", "key"],
    ["true", ""],
    ["true", "   "],
  ]) {
    const markup = await render(flag, sitekey);
    const { page, scripts, calls } = await harness(t, { markup });
    assert.equal(await page.locator("form").count(), 0);
    assert.match(
      await page.locator("body").textContent(),
      /Waitlist signup is not open yet/,
    );
    assert.equal(scripts.length, 0);
    assert.equal(calls.length, 0);
  }
});

test("without JavaScript the form cannot send email through a browser navigation", async (t) => {
  const { page, calls, scripts } = await harness(t, { noScript: true });
  assert.equal(await page.locator("form").isVisible(), false);
  assert.equal(
    await page.locator("[data-waitlist-fallback]").isVisible(),
    true,
  );
  assert.equal(await page.locator("form").getAttribute("method"), "post");
  assert.equal(calls.length + scripts.length, 0);
});

test("async-loaded Turnstile mounts without ready() and remounts from its cached API with a fresh-token gate", async (t) => {
  const { page, calls, scripts, pageErrors } = await harness(t);
  await page.waitForFunction(() => window.__turnstile?.renders === 1);
  assert.deepEqual(await page.evaluate(() => ({
    async: window.__turnstile.async,
    defer: window.__turnstile.defer,
    readyCalls: window.__turnstile.readyCalls,
  })), { async: true, defer: true, readyCalls: 0 });
  assert.equal(await page.locator("button[type=submit]").isDisabled(), true);
  await page.getByLabel("Email address", { exact: true }).fill("person@example.com");
  await page.locator("form").dispatchEvent("submit");
  assert.equal(calls.length, 0, "mounting the API does not authorize signup");
  await verify(page, "before-navigation-token");
  assert.equal(await page.locator("button[type=submit]").isEnabled(), true);

  await page.evaluate(() => {
    window.__waitlist.disposeWaitlists();
    window.__waitlist.initializeWaitlists();
  });
  await page.waitForFunction(() => window.__turnstile.renders === 2);
  assert.equal(scripts.length, 1, "remounting reuses the loaded API");
  assert.equal(await page.evaluate(() => window.__turnstile.removes), 1);
  assert.equal(await page.locator("button[type=submit]").isDisabled(), true);
  await page.locator("form").dispatchEvent("submit");
  assert.equal(calls.length, 0, "a previous widget's token is not reused");
  await verify(page, "after-navigation-token");
  await page.locator("button[type=submit]").click();
  await outcome(page, "success");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].postDataJSON().token, "after-navigation-token");
  assert.equal(await page.evaluate(() => window.__turnstile.readyCalls), 0);
  assert.deepEqual(pageErrors, []);
});

test("the operator check flag does not open the public landing form", async (t) => {
  const markup = await render("false", "test-public-key", true, {
    env: {
      PUBLIC_WAITLIST_SIGNUP_CHECK_ENABLED: "true",
      CONTEXT: "production",
    },
  });
  const { page, calls, scripts } = await harness(t, { markup });
  assert.equal(await page.locator("form").count(), 0);
  assert.match(await page.locator("body").textContent(), /Waitlist signup is not open yet/);
  assert.equal(await page.locator('a[href="/waitlist-check/"]').count(), 0);
  assert.equal(calls.length + scripts.length, 0);
});

test("operator signup uses the same editable form, Turnstile and request flow through retries", async (t) => {
  const behavior = {
    status: 403,
    markup: await render("false", "test-public-key", false, {
      env: {
        PUBLIC_WAITLIST_SIGNUP_CHECK_ENABLED: "true",
        CONTEXT: "production",
      },
      props: { operatorCheck: true },
    }),
  };
  const { page, calls } = await harness(t, behavior);
  const email = page.getByLabel("Email address", { exact: true });
  await verify(page);
  assert.equal(await email.inputValue(), "");
  assert.equal(await email.getAttribute("readonly"), null);
  await email.fill("operator@example.test");
  await page.locator("button[type=submit]").click();
  await outcome(page, "error");
  assert.equal(await email.getAttribute("readonly"), null);
  assert.equal(await email.inputValue(), "operator@example.test");
  await verify(page, "replacement-token");
  assert.equal(await email.getAttribute("readonly"), null);
  Object.assign(behavior, { status: 200 });
  await page.locator("button[type=submit]").click();
  await outcome(page, "success");
  assert.deepEqual(calls.map((call) => call.postDataJSON()), [
    { email: "operator@example.test", token: "fresh-token", website: "" },
    { email: "operator@example.test", token: "replacement-token", website: "" },
  ]);
});

test("new and duplicate signups share success feedback, private payload transport, reset, and focus", async (t) => {
  for (let duplicate = 0; duplicate < 2; duplicate++) {
    const { page, calls, scripts } = await harness(t);
    await verify(page);
    assert.deepEqual(
      await page.evaluate(() => {
        const options = window.__turnstile.options;
        return [
          options.sitekey,
          options.action,
          options.size,
          options["response-field"],
        ];
      }),
      ["test-public-key", "waitlist_join", "compact", false],
    );
    await submit(page);
    await outcome(page, "success");
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].postDataJSON(), {
      email: "person@example.com",
      token: "fresh-token",
      website: "",
    });
    const headers = await calls[0].allHeaders();
    assert.equal(headers.origin, "https://awc-ui.dev");
    assert.equal(headers.referer, undefined);
    assert.equal(headers.cookie, undefined);
    assert.equal((await scripts[0].allHeaders()).referer, undefined);
    assert.equal(await countResets(page), 1);
    assert.equal(await page.locator("form").isVisible(), false);
    assert.equal(
      await page.locator("[data-waitlist-status]").textContent(),
      "Thank you! Your waitlist request has been received. If this address is already on the list, you’re all set.",
    );
    assert.equal(
      await page.evaluate(
        () =>
          document.activeElement ===
          document.querySelector("[data-waitlist-status]"),
      ),
      true,
    );
    assert.equal(
      await page.getByLabel("Email address", { exact: true }).inputValue(),
      "",
    );
  }
});

test("server, malformed response, and network failures preserve email and permit a fresh-token retry", async (t) => {
  for (const [name, behavior] of [
    ["verification rejected", { status: 403 }],
    ["rate limited", { status: 429 }],
    ["service unavailable", { status: 503 }],
    ["invalid JSON", { response: "bad json" }],
    ["not acknowledged", { response: { ok: false } }],
    ["network error", { networkFail: true }],
  ]) {
    await t.test(name, async (t) => {
      const { page, calls } = await harness(t, behavior);
      await verify(page);
      await submit(page);
      await outcome(page, "error");
      assert.equal(
        await page.getByLabel("Email address", { exact: true }).inputValue(),
        "person@example.com",
      );
      assert.equal(await countResets(page), 1);
      assert.equal(
        await page.locator("button[type=submit]").isDisabled(),
        true,
      );
      const message = await page
        .locator("[data-waitlist-status]")
        .textContent();
      await verify(page, "replacement-token");
      assert.equal(await page.locator("button[type=submit]").isEnabled(), true);
      assert.equal(
        await page.locator("[data-waitlist-status]").textContent(),
        message,
      );
      Object.assign(behavior, {
        status: 200,
        response: { ok: true },
        networkFail: false,
      });
      await page.locator("button[type=submit]").click();
      await outcome(page, "success");
      assert.equal(calls[1].postDataJSON().token, "replacement-token");
      assert.equal(await countResets(page), 2);
    });
  }
});

test("native email validation and expired challenge prevent requests until corrected", async (t) => {
  const { page, calls } = await harness(t);
  await verify(page);
  await page.getByLabel("Email address", { exact: true }).fill("not-an-email");
  await page.locator("button[type=submit]").click();
  assert.equal(calls.length, 0);
  await page.evaluate(() => window.__turnstile.options["expired-callback"]());
  assert.equal(await page.locator("button[type=submit]").isDisabled(), true);
  await page.getByRole("button", { name: "Retry security check" }).click();
  assert.equal(await countResets(page), 1);
  await verify(page);
  await submit(page);
  await outcome(page, "success");
});

test("script-load failure has an accessible retry", async (t) => {
  const { page, scripts } = await harness(t, { loaderFail: true });
  await page.getByRole("button", { name: "Retry security check" }).waitFor();
  assert.equal(await page.locator("button[type=submit]").isDisabled(), true);
  await page.getByRole("button", { name: "Retry security check" }).click();
  await verify(page);
  assert.equal(scripts.length, 2);
  assert.equal(await page.locator("button[type=submit]").isEnabled(), true);
});

test("script-load timeout exposes retry rather than leaving signup pending forever", async (t) => {
  const { page, release } = await harness(t, {
    loaderStall: true,
    clock: true,
  });
  await page.clock.fastForward(15_001);
  await outcome(page, "error");
  assert.equal(
    await page
      .getByRole("button", { name: "Retry security check" })
      .isVisible(),
    true,
  );
  assert.equal(await page.locator("button[type=submit]").isDisabled(), true);
  release();
});

test("pending requests lock email and prevent duplicate submissions", async (t) => {
  const { page, calls, release } = await harness(t, { stall: true });
  await verify(page);
  await submit(page);
  await page.waitForFunction(
    () => document.querySelector("form").getAttribute("aria-busy") === "true",
  );
  assert.equal(
    await page
      .getByLabel("Email address", { exact: true })
      .getAttribute("readonly"),
    "",
  );
  assert.equal(await page.locator("button[type=submit]").isDisabled(), true);
  await page.locator("form").dispatchEvent("submit");
  assert.equal(calls.length, 1);
  release();
  await outcome(page, "success");
});

test("request timeout resets the single-use token and preserves the email", async (t) => {
  const { page, release } = await harness(t, { stall: true, clock: true });
  await verify(page);
  await submit(page);
  await page.clock.fastForward(15_001);
  await page.waitForFunction(() =>
    document
      .querySelector("[data-waitlist-status]")
      .textContent.includes("timed out"),
  );
  assert.equal(await countResets(page), 1);
  assert.equal(
    await page.getByLabel("Email address", { exact: true }).inputValue(),
    "person@example.com",
  );
  release();
});

test("mobile layout, keyboard order, repeated initialization, and navigation cleanup", async (t) => {
  const { page, scripts } = await harness(t, {
    markup: await render("true", "test-public-key", true),
    viewport: { width: 320, height: 1000 },
  });
  await verify(page);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    true,
  );
  await page.getByLabel("Email address", { exact: true }).focus();
  await page.keyboard.press("Tab");
  assert.equal(
    await page.evaluate(() => document.activeElement.textContent),
    "Privacy Policy",
  );
  await page.evaluate(() => window.__waitlist.initializeWaitlists());
  assert.equal(scripts.length, 1);
  if (process.env.WAITLIST_SCREENSHOT_PATH) {
    await page
      .locator(".awc-waitlist")
      .screenshot({ path: process.env.WAITLIST_SCREENSHOT_PATH });
  }
  await page.evaluate(() => window.__waitlist.disposeWaitlists());
  assert.equal(await page.evaluate(() => window.__turnstile.removes), 1);
});


test("signup includes only the currently consented measurement and does not emit browser conversions", async (t) => {
  for (const granted of [true, false]) {
    const { page, calls } = await harness(t);
    const advertising = { consent: true, version: "advertising-2026-10-06-v1", token: "A".repeat(43), fbp: `fb.1.${Date.now()}.123` };
    await page.evaluate(({ granted, advertising }) => {
      window.__adCalls = 0;
      window.__adGranted = granted;
      window.awcAdvertising = { signupMeasurement() { return window.__adGranted ? advertising : undefined; } };
      window.gtag = () => { window.__adCalls++; };
      window.fbq = () => { window.__adCalls++; };
    }, { granted, advertising });
    await verify(page);
    await submit(page);
    await outcome(page, "success");
    assert.deepEqual(calls[0].postDataJSON().advertising, granted ? advertising : undefined);
    assert.equal(await page.evaluate(() => window.__adCalls), 0);
  }
});

test("optional measurement errors cannot prevent waitlist signup", async (t) => {
  const { page, calls } = await harness(t);
  await page.evaluate(() => {
    window.awcAdvertising = { signupMeasurement() { throw new DOMException("Blocked", "SecurityError"); } };
  });
  await verify(page);
  await submit(page);
  await outcome(page, "success");
  assert.equal(calls[0].postDataJSON().advertising, undefined);
});


test("rejecting the consent panel leaves the real waitlist usable on desktop and mobile", async (t) => {
  for (const [name, viewport] of [["desktop", { width: 1280, height: 900 }], ["mobile", { width: 360, height: 800 }]]) {
    const { page, calls } = await harness(t, { consent: true, viewport, markup: await render("true", "test-public-key", true) });
    await verify(page);
    await page.locator(".awc-waitlist").scrollIntoViewIfNeeded();
    if (process.env.CONSENT_SCREENSHOT_DIRECTORY) await page.screenshot({ path: `${process.env.CONSENT_SCREENSHOT_DIRECTORY}/${name}-before.png` });
    await page.getByRole("button", { name: "Reject advertising", exact: true }).click();
    await page.locator(".awc-waitlist").scrollIntoViewIfNeeded();
    if (process.env.CONSENT_SCREENSHOT_DIRECTORY) await page.screenshot({ path: `${process.env.CONSENT_SCREENSHOT_DIRECTORY}/${name}-after.png` });
    assert.equal(await page.locator(".awc-advertising-panel").isVisible(), false);
    assert.equal(await page.getByRole("button", { name: "Join the waitlist", exact: true }).isVisible(), true);
    await submit(page);
    await outcome(page, "success");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].postDataJSON().advertising, undefined);
  }
});

test(
  "DEV preview joins the local waitlist with real AWC controls and sends no token or email",
  { skip: !runtimeDir && "The AWC md3 runtime is not staged and core dist is unavailable." },
  async (t) => {
    const markup = await render("false", "test-public-key", false, {
      env: { DEV: true, PROD: false, CONTEXT: "development" },
      props: { awcControls: true },
    });
    const { page, calls, scripts, pageErrors } = await harness(t, {
      markup,
      awcRuntime: true,
      response: { ok: true },
      response: { ok: true, development: true },
    });
    await page.waitForFunction(
      () => Boolean(customElements.get("awc-text-field") && customElements.get("awc-button")),
    );

    const email = page.getByLabel("Email address", { exact: true });
    const field = page.locator("awc-text-field#waitlist-email");
    const join = page.getByRole("button", { name: "Join the waitlist", exact: true });
    assert.equal(await field.evaluate((element) => element.localName), "awc-text-field");
    assert.equal(await join.isVisible(), true);
    assert.equal(await page.locator("form").getAttribute("action"), "/api/waitlist");
    assert.equal(await page.locator("form").getAttribute("method"), "post");
    assert.equal(await page.locator("[data-waitlist-preview]").count(), 1);
    assert.equal(await page.locator("form").evaluate((form) => form.noValidate), true);
    await email.fill("not-an-email");
    await join.click();
    await page.waitForFunction(() => {
      const input = document.querySelector("awc-text-field#waitlist-email");
      return input?.hasAttribute("error") && Boolean(input.getAttribute("error-text"));
    });
    assert.equal(calls.length, 0);
    assert.equal(scripts.length, 0, "development signup skips Turnstile");

    await email.fill("preview@example.test");
    await page.waitForFunction(() => {
      const input = document.querySelector("awc-text-field#waitlist-email");
      return !input?.hasAttribute("error") && !input?.getAttribute("error-text");
    });
    await join.click();
    await page.waitForFunction(() =>
      document.querySelector("[data-waitlist-status]")?.textContent?.includes("Saved to the development waitlist. No email was sent."),
    );
    assert.equal(calls.length, 1, "development signup uses only the mocked same-origin endpoint");
    assert.deepEqual(calls[0].postDataJSON(), {
      email: "preview@example.test",
      website: "",
    });
    assert.equal(scripts.length, 0, "development signup does not request verification");
    assert.deepEqual(pageErrors, []);
  },
);

test(
  "production AWC controls expose inline email errors and clear them on input before any signup request",
  { skip: !runtimeDir && "The AWC md3 runtime is not staged and core dist is unavailable." },
  async (t) => {
    const markup = await render("true", "test-public-key", false, {
      env: { DEV: false, PROD: true, CONTEXT: "production" },
      props: { awcControls: true },
    });
    const { page, calls, scripts, pageErrors } = await harness(t, {
      markup,
      awcRuntime: true,
    });
    await page.waitForFunction(
      () => Boolean(customElements.get("awc-text-field") && customElements.get("awc-button")),
    );
    await page.waitForFunction(() => window.__turnstile?.renders === 1);
    const email = page.getByLabel("Email address", { exact: true });
    const field = page.locator("awc-text-field#waitlist-email");
    const submit = page.locator("awc-button[data-waitlist-submit]");
    assert.equal(await submit.getAttribute("type"), "submit");
    assert.equal(await submit.textContent(), "Join the waitlist");
    assert.equal(await page.locator("form").evaluate((form) => form.noValidate), true);
    await verify(page, "production-awc-token");

    await email.fill("not-an-email");
    await submit.click();
    await page.waitForFunction(() => {
      const input = document.querySelector("awc-text-field#waitlist-email");
      return input?.hasAttribute("error") && Boolean(input.getAttribute("error-text"));
    });
    assert.equal(calls.length, 0, "invalid email never reaches the mocked signup endpoint");

    await email.fill("person@example.test");
    await page.waitForFunction(() => {
      const input = document.querySelector("awc-text-field#waitlist-email");
      return !input?.hasAttribute("error") && !input?.getAttribute("error-text");
    });
    assert.equal(calls.length, 0, "correcting an error does not submit the form");
    assert.equal(scripts.length, 1, "production verification is served by the local Turnstile mock");
    await submit.click();
    await outcome(page, "success");
    assert.equal(calls.length, 1, "the AWC button submits a valid production signup");
    assert.deepEqual(calls[0].postDataJSON(), {
      email: "person@example.test",
      token: "production-awc-token",
      website: "",
    });
    const headers = await calls[0].allHeaders();
    assert.equal(headers.origin, "https://awc-ui.dev");
    assert.equal(
      await page.locator("[data-waitlist-status]").textContent(),
      "Thank you! Your waitlist request has been received. If this address is already on the list, you’re all set.",
    );
    assert.deepEqual(pageErrors, []);
  },
);
