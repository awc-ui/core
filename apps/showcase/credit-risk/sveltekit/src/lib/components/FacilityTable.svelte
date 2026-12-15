<!--
  Facilities booked to one counterparty.

  CURRENCY IS THE TRAP HERE. `commitment` and `drawn` are denominated in the
  facility's OWN currency; `commitmentEur`/`drawnEur` are the converted twins and
  `ead` is always EUR. The commitment column therefore formats with
  `{ currency: facility.currency }` and shows the EUR equivalent underneath,
  while the EAD column formats in the base currency with no override. Mixing the
  two would quietly report a RON line as if it were euros.
-->
<script lang="ts">
  import { getFacilitiesFor, type Facility } from '@awc-ui/showcase-kit/data';
  import { TABLES } from '@awc-ui/showcase-kit/credit-risk';
  import { t } from '$lib/showcase';
  import { route } from '$lib/routes';
  import Drill from './Drill.svelte';
  import EmptyState from './EmptyState.svelte';
  import Chips from '$lib/bits/Chips.svelte';

  export let counterpartyId: string;

  $: rows = getFacilitiesFor(counterpartyId) as Facility[];
  $: head = [
    { label: $t('table.facility') },
    { label: $t('table.type') },
    { label: $t('table.currency') },
    { label: $t('table.commitment'), numeric: true },
    { label: $t('table.ead'), numeric: true },
    { label: $t('table.utilisation'), numeric: true },
    { label: $t('table.margin'), numeric: true },
    { label: $t('table.maturity') },
    { label: $t('table.status') },
  ];
</script>

{#if rows.length === 0}
  <EmptyState message={$t('empty.facilities')} />
{:else}
  <awc-table-container variant="outlined">
    <!--
      awc-table ratchets its height by default (keep-height) so paging cannot make
      the page jump. That baseline is measured once and never recomputed, so a
      density change strands the taller height and leaves dead space below the
      rows — 176px at rung -4. Nothing pages here, so the ratchet earns little;
      live density switching matters more.
    -->
    <awc-table
      label={$t('screen.facilities.title')}
      column-template={TABLES.facilities.columns}
      min-width={TABLES.facilities.minWidth}
      keep-height="false"
      striped
    >
      <awc-table-head>
        <awc-table-row rowgroup="head">
          {#each head as cell (cell.label)}
            <awc-table-cell head scope="col" numeric={cell.numeric || undefined}>
              {cell.label}
            </awc-table-cell>
          {/each}
        </awc-table-row>
      </awc-table-head>
      <awc-table-body>
        {#each rows as facility (facility.id)}
          <awc-table-row value={facility.id}>
            <awc-table-cell>
              <Drill href={route.facility(facility.id)}>{facility.id}</Drill>
            </awc-table-cell>
            <awc-table-cell>{$t(facility.typeKey)}</awc-table-cell>
            <awc-table-cell>{facility.currency}</awc-table-cell>
            <awc-table-cell numeric>
              <span class="num">
                {$t.formatCurrency(facility.commitment, {
                  currency: facility.currency,
                  notation: 'compact',
                })}
              </span>
              {#if facility.currency !== 'EUR'}
                <br />
                <span class="muted num" style="font: var(--md-sys-typescale-label-small-font)">
                  {$t.formatCurrency(facility.commitmentEur, { notation: 'compact' })}
                </span>
              {/if}
            </awc-table-cell>
            <awc-table-cell numeric>{$t.formatCurrency(facility.ead, { notation: 'compact' })}</awc-table-cell>
            <awc-table-cell numeric>
              {$t.formatPercent(facility.utilisation, { maximumFractionDigits: 0 })}
            </awc-table-cell>
            <awc-table-cell numeric>
              {$t('unit.bps', { value: $t.formatNumber(facility.marginBps) })}
            </awc-table-cell>
            <awc-table-cell>{$t.formatDate(facility.maturityDate, 'medium')}</awc-table-cell>
            <awc-table-cell>
              <Chips kind="facility" value={facility.status} />
            </awc-table-cell>
          </awc-table-row>
        {/each}
      </awc-table-body>
    </awc-table>
  </awc-table-container>
{/if}
