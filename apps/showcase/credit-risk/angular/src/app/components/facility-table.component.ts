import { Component, CUSTOM_ELEMENTS_SCHEMA, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { getFacilitiesFor, type Facility } from '@awc-ui/showcase-kit/data';
import { TABLES } from '@awc-ui/showcase-kit/credit-risk';
import { ShowcaseComponent } from '../lib/screen.base';
import { ChipComponent } from './bits.component';
import { EmptyStateComponent } from './empty-state.component';

/**
 * Facilities booked to one counterparty.
 *
 * CURRENCY IS THE TRAP HERE. `commitment` and `drawn` are denominated in the
 * facility's OWN currency; `commitmentEur`/`drawnEur` are the converted twins
 * and `ead` is always EUR. The commitment column therefore formats with
 * `{ currency: facility.currency }` and shows the EUR equivalent underneath,
 * while the EAD column formats in the base currency with no override. Mixing the
 * two would quietly report a RON line as if it were euros.
 */
@Component({
  selector: 'awc-facility-table',
  standalone: true,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  styles: ':host { display: contents; }',
  imports: [RouterLink, ChipComponent, EmptyStateComponent],
  template: `
    @if (rows.length === 0) {
      <awc-empty-state [message]="t('empty.facilities')" />
    } @else {
      <awc-table-container variant="outlined">
        <awc-table
          [attr.label]="t('screen.facilities.title')"
          [attr.column-template]="columns"
          [attr.min-width]="minWidth"
          keep-height="false"
          striped
        >
          <awc-table-head>
            <awc-table-row rowgroup="head">
              @for (cell of head; track cell.label) {
                <awc-table-cell head scope="col" [attr.numeric]="cell.numeric ? '' : null">
                  {{ cell.label }}
                </awc-table-cell>
              }
            </awc-table-row>
          </awc-table-head>
          <awc-table-body>
            @for (facility of rows; track facility.id) {
              <awc-table-row [attr.value]="facility.id">
                <awc-table-cell>
                  <a class="drill" [routerLink]="appPath(route.facility(facility.id))">
                    {{ facility.id }}
                  </a>
                </awc-table-cell>
                <awc-table-cell>{{ t(facility.typeKey) }}</awc-table-cell>
                <awc-table-cell>{{ facility.currency }}</awc-table-cell>
                <awc-table-cell numeric>
                  <span class="num">
                    {{
                      t.formatCurrency(facility.commitment, {
                        currency: facility.currency,
                        notation: 'compact'
                      })
                    }}
                  </span>
                  @if (facility.currency !== 'EUR') {
                    <br />
                    <span class="muted num" style="font: var(--md-sys-typescale-label-small-font)">
                      {{ t.formatCurrency(facility.commitmentEur, { notation: 'compact' }) }}
                    </span>
                  }
                </awc-table-cell>
                <awc-table-cell numeric>
                  {{ t.formatCurrency(facility.ead, { notation: 'compact' }) }}
                </awc-table-cell>
                <awc-table-cell numeric>
                  {{ t.formatPercent(facility.utilisation, { maximumFractionDigits: 0 }) }}
                </awc-table-cell>
                <awc-table-cell numeric>
                  {{ t('unit.bps', { value: t.formatNumber(facility.marginBps) }) }}
                </awc-table-cell>
                <awc-table-cell>{{ t.formatDate(facility.maturityDate, 'medium') }}</awc-table-cell>
                <awc-table-cell>
                  <awc-chip awcChip kind="facility" [value]="facility.status"></awc-chip>
                </awc-table-cell>
              </awc-table-row>
            }
          </awc-table-body>
        </awc-table>
      </awc-table-container>
    }
  `,
})
export class FacilityTableComponent extends ShowcaseComponent {
  @Input({ required: true }) counterpartyId!: string;

  protected readonly columns = TABLES.facilities.columns;
  protected readonly minWidth = TABLES.facilities.minWidth;

  protected get rows(): Facility[] {
    return getFacilitiesFor(this.counterpartyId);
  }

  protected get head(): { label: string; numeric?: boolean }[] {
    return [
      { label: this.t('table.facility') },
      { label: this.t('table.type') },
      { label: this.t('table.currency') },
      { label: this.t('table.commitment'), numeric: true },
      { label: this.t('table.ead'), numeric: true },
      { label: this.t('table.utilisation'), numeric: true },
      { label: this.t('table.margin'), numeric: true },
      { label: this.t('table.maturity') },
      { label: this.t('table.status') },
    ];
  }
}
