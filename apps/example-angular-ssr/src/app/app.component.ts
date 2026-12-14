import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';

@Component({
  selector: 'app-root',
  standalone: true,
  // CUSTOM_ELEMENTS_SCHEMA lets Angular's template compiler accept <awc-*> elements.
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <main style="padding:40px;font-family:system-ui,sans-serif;display:grid;gap:20px;max-width:640px">
      <h1 style="margin:0">AWC UI — Angular SSR (DSD)</h1>
      <p style="margin:0;color:#555">Prerendered by Angular, then given Declarative Shadow DOM by the AWC UI hydrate module.</p>
      <awc-card variant="elevated">
        <div style="padding:20px;display:grid;gap:16px">
          <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
            <awc-button variant="filled">Filled</awc-button>
            <awc-button variant="outlined">Outlined</awc-button>
            <awc-badge value="3"></awc-badge>
          </div>
          <awc-checkbox checked>Server-checked</awc-checkbox>
        </div>
      </awc-card>
    </main>
  `,
})
export class AppComponent {}
