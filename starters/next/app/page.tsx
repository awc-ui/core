// A Next.js Server Component. The static components come from
// `@awc-ui/react/server`, which server-renders each component's Declarative
// Shadow DOM (via @awc-ui/core/hydrate) and hydrates on the client — so the
// very first paint is styled, no flash. The interactive pieces (theme switch,
// chart with JS-property data) are small client components.
import {
  AwcAppBar,
  AwcCard,
  AwcTable,
  AwcTableContainer,
  AwcTableHead,
  AwcTableBody,
  AwcTableRow,
  AwcTableCell,
} from '@awc-ui/react/server';
import { ThemeSwitch } from './theme-switch';
import { SessionsChart } from './sessions-chart';

function StatCard({
  label,
  value,
  delta,
  variant,
}: {
  label: string;
  value: string;
  delta: string;
  variant: 'elevated' | 'filled';
}) {
  return (
    <AwcCard variant={variant}>
      <div style={{ padding: 16, display: 'grid', gap: 4 }}>
        <span style={{ font: 'var(--md-sys-typescale-label-large)', color: 'var(--md-sys-color-on-surface-variant)' }}>
          {label}
        </span>
        <span style={{ font: 'var(--md-sys-typescale-headline-medium)' }}>{value}</span>
        <span style={{ font: 'var(--md-sys-typescale-body-small)', color: 'var(--md-sys-color-primary)' }}>
          {delta}
        </span>
      </div>
    </AwcCard>
  );
}

export default function Page() {
  return (
    <>
      <AwcAppBar headline="Acme Analytics" subtitle="Overview">
        <ThemeSwitch />
      </AwcAppBar>

      <main
        style={{
          padding: 24,
          fontFamily: 'system-ui, sans-serif',
          display: 'grid',
          gap: 20,
          maxWidth: 840,
          margin: '0 auto',
        }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
          <StatCard label="Revenue" value="$48.2k" delta="+12% vs last month" variant="elevated" />
          <StatCard label="Active users" value="1,284" delta="+4.6% vs last month" variant="filled" />
        </div>

        <AwcCard variant="outlined">
          <div style={{ padding: 16 }}>
            <SessionsChart />
          </div>
        </AwcCard>

        <AwcTableContainer>
          <AwcTable columnTemplate="2fr 1fr 1fr" label="Recent invoices" striped>
            <AwcTableHead>
              <AwcTableRow rowgroup="head">
                <AwcTableCell head scope="col">Client</AwcTableCell>
                <AwcTableCell head scope="col" numeric>Amount</AwcTableCell>
                <AwcTableCell head scope="col">Status</AwcTableCell>
              </AwcTableRow>
            </AwcTableHead>
            <AwcTableBody>
              <AwcTableRow value="inv-1">
                <AwcTableCell>Acme Corp</AwcTableCell>
                <AwcTableCell numeric>$1,200</AwcTableCell>
                <AwcTableCell>Paid</AwcTableCell>
              </AwcTableRow>
              <AwcTableRow value="inv-2">
                <AwcTableCell>Globex</AwcTableCell>
                <AwcTableCell numeric>$860</AwcTableCell>
                <AwcTableCell>Pending</AwcTableCell>
              </AwcTableRow>
              <AwcTableRow value="inv-3">
                <AwcTableCell>Initech</AwcTableCell>
                <AwcTableCell numeric>$2,400</AwcTableCell>
                <AwcTableCell>Paid</AwcTableCell>
              </AwcTableRow>
            </AwcTableBody>
          </AwcTable>
        </AwcTableContainer>
      </main>
    </>
  );
}
