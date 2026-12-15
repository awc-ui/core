'use client';

/**
 * Facilities booked to one counterparty.
 *
 * CURRENCY IS THE TRAP HERE. `commitment` and `drawn` are denominated in the
 * facility's OWN currency; `commitmentEur`/`drawnEur` are the converted twins and
 * `ead` is always EUR. The commitment column therefore formats with
 * `{ currency: facility.currency }` and shows the EUR equivalent underneath,
 * while the EAD column formats in the base currency with no override. Mixing the
 * two would quietly report a RON line as if it were euros.
 */

import { getFacilitiesFor, type Facility } from '@awc-ui/showcase-kit/data';
import { useT } from '@/lib/showcase';
import { route } from '@/lib/routes';
import { TABLES } from '@awc-ui/showcase-kit/credit-risk';
import { Drill, EmptyState } from './Shell';
import { FacilityStatusChip } from './bits';

export function FacilityTable({ counterpartyId }: { counterpartyId: string }) {
  const t = useT();
  const rows: Facility[] = getFacilitiesFor(counterpartyId);

  if (rows.length === 0) {
    return <EmptyState message={t('empty.facilities')} />;
  }

  return (
    <awc-table-container variant="outlined">
      <awc-table
        label={t('screen.facilities.title')}
        column-template={TABLES.facilities.columns}
        min-width={TABLES.facilities.minWidth}
        // awc-table ratchets its height by default (keep-height) so paging cannot make
        // the page jump. That baseline is measured once and never recomputed, so a
        // density change strands the taller height and leaves dead space below the
        // rows — 176px at rung -4. Pagination already holds the row count steady
        // here, so the ratchet earns little; live density switching matters more.
        keep-height="false"
        striped
      >
        <awc-table-head>
          <awc-table-row rowgroup="head">
            <awc-table-cell head scope="col">
              {t('table.facility')}
            </awc-table-cell>
            <awc-table-cell head scope="col">
              {t('table.type')}
            </awc-table-cell>
            <awc-table-cell head scope="col">
              {t('table.currency')}
            </awc-table-cell>
            <awc-table-cell head scope="col" numeric>
              {t('table.commitment')}
            </awc-table-cell>
            <awc-table-cell head scope="col" numeric>
              {t('table.ead')}
            </awc-table-cell>
            <awc-table-cell head scope="col" numeric>
              {t('table.utilisation')}
            </awc-table-cell>
            <awc-table-cell head scope="col" numeric>
              {t('table.margin')}
            </awc-table-cell>
            <awc-table-cell head scope="col">
              {t('table.maturity')}
            </awc-table-cell>
            <awc-table-cell head scope="col">
              {t('table.status')}
            </awc-table-cell>
          </awc-table-row>
        </awc-table-head>
        <awc-table-body>
          {rows.map((facility) => (
            <awc-table-row key={facility.id} value={facility.id}>
              <awc-table-cell>
                <Drill href={route.facility(facility.id)}>{facility.id}</Drill>
              </awc-table-cell>
              <awc-table-cell>{t(facility.typeKey)}</awc-table-cell>
              <awc-table-cell>{facility.currency}</awc-table-cell>
              <awc-table-cell numeric>
                <span className="num">
                  {t.formatCurrency(facility.commitment, {
                    currency: facility.currency,
                    notation: 'compact',
                  })}
                </span>
                {facility.currency === 'EUR' ? null : (
                  <>
                    <br />
                    <span className="muted num" style={{ font: 'var(--md-sys-typescale-label-small-font)' }}>
                      {t.formatCurrency(facility.commitmentEur, { notation: 'compact' })}
                    </span>
                  </>
                )}
              </awc-table-cell>
              <awc-table-cell numeric>{t.formatCurrency(facility.ead, { notation: 'compact' })}</awc-table-cell>
              <awc-table-cell numeric>
                {t.formatPercent(facility.utilisation, { maximumFractionDigits: 0 })}
              </awc-table-cell>
              <awc-table-cell numeric>{t('unit.bps', { value: t.formatNumber(facility.marginBps) })}</awc-table-cell>
              <awc-table-cell>{t.formatDate(facility.maturityDate, 'medium')}</awc-table-cell>
              <awc-table-cell>
                <FacilityStatusChip status={facility.status} />
              </awc-table-cell>
            </awc-table-row>
          ))}
        </awc-table-body>
      </awc-table>
    </awc-table-container>
  );
}
