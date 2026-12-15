// A Next.js Server Component. It imports the SSR wrappers from
// `@awc-ui/react/server`, which server-render each component's Declarative
// Shadow DOM (via @awc-ui/core/hydrate) and hydrate on the client — so the very
// first paint is styled, no flash. Swap the import to `@awc-ui/react` for
// client-only rendering.
import { AwcButton, AwcCheckbox, AwcBadge, AwcCard } from '@awc-ui/react/server';

export default function Page() {
  return (
    <main style={{ padding: 40, fontFamily: 'system-ui, sans-serif', display: 'grid', gap: 20, maxWidth: 640 }}>
      <h1 style={{ margin: 0 }}>AWC UI — server-rendered (DSD)</h1>
      <p style={{ margin: 0, color: '#555' }}>
        These Material Design 3 web components are rendered on the server with
        Declarative Shadow DOM, then hydrated on the client.
      </p>

      <AwcCard variant="elevated">
        <div style={{ padding: 20, display: 'grid', gap: 16 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <AwcButton variant="filled">Filled</AwcButton>
            <AwcButton variant="outlined">Outlined</AwcButton>
            <AwcButton variant="text">Text</AwcButton>
            <AwcBadge value="3" />
          </div>
          <AwcCheckbox checked>Server-checked</AwcCheckbox>
        </div>
      </AwcCard>
    </main>
  );
}
