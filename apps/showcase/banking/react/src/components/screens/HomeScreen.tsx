/**
 * Home — what someone opens the app to see.
 *
 * FOUR HEADLINES, THEN THE ACCOUNTS, THEN WHAT NEEDS ATTENTION. The order is
 * the reading order of the question "am I fine?": the net figure first, then
 * where the money physically is, then anything unusual. Everything below the
 * fold is elaboration.
 *
 * NOTHING HERE COMPUTES ANYTHING. Every figure is a field on a kit record or
 * the return value of a kit function: `headlines()` for the tiles,
 * `balanceSeries()` for the curve, `accountSummaries()` for the per-account
 * movement, `budgetOverall()` for the meter, `upcomingCharges()` for the list.
 * The only thing this file decides is what is on screen.
 */

import { useRef, useState } from 'react';
import {
  BALANCE_WINDOWS,
  balanceHistory,
  balanceHistoryCopy,
  isBalanceWindow,
  BASE_CURRENCY,
  accountSummaries,
  balanceSeries,
  budgetOverall,
  getCards,
  getPrimaryAccount,
  getProfile,
  getTotals,
  getTransactions,
  headlines,
  upcomingCharges,
} from '@awc-ui/showcase-kit/banking';
import { useT } from '@/lib/showcase';
import { route, withBase } from '@/lib/routes';
import { Link } from '@/lib/router';
import { Panel, Screen } from '../Shell';
import { AreaChart, useCustomEvent } from '../elements';
import {
  AccountKindChip,
  CardStateChip,
  BudgetMeter,
  Count,
  CurrencyChip,
  DateText,
  Drill,
  Flow,
  KpiTile,
  Money,
  Percent,
  Signed,
  TxnStatusDot,
  VaultMeter,
} from '../bits';
import { TransactionRow } from './StatementParts';

export function HomeScreen() {
  const t = useT();
  const totals = getTotals();
  const profile = getProfile();
  const primary = getPrimaryAccount();
  const summaries = accountSummaries();
  const curve = balanceSeries();
  const [window, setWindow] = useState(12);
  const history = balanceHistory(window);
  const copy = balanceHistoryCopy(t.locale);
  const windowRef = useRef<HTMLElement | null>(null);
  useCustomEvent<CustomEvent<{ values: string[] }>>(windowRef, 'mdSelectionChange', (event) => {
    const next = Number(event.detail.values[0]);
    if (isBalanceWindow(next)) setWindow(next);
  });
  const budget = budgetOverall();
  const charges = upcomingCharges(4);
  const cards = getCards();
  /* The last handful of movements, not a filtered set — this is a preview of
     the statement and the statement's own default order is what it previews. */
  const recent = getTransactions({ limit: 6 });

  return (
    <Screen
      title={t('banking.screen.home.title')}
      subtitle={t('banking.screen.home.subtitle')}
      aside={
        <>
          <awc-button
            variant="tonal"
            size="sm"
            icon="currency_exchange"
            href={withBase(route.exchange())}
          >
            {t('banking.action.exchange')}
          </awc-button>
          <awc-button
            variant="text"
            size="sm"
            icon="receipt_long"
            href={withBase(route.transactions())}
          >
            {t('banking.action.statement')}
          </awc-button>
        </>
      }
    >
      <section className="kpi-grid">
        {headlines().map((h) => (
          <KpiTile
            key={h.labelKey}
            label={t(h.labelKey)}
            value={<Money value={h.valueEur} compact />}
            hint={
              h.changePct === null ? null : (
                <>
                  <Signed value={h.changePct} kind="percent" />{' '}
                  {h.labelKey === 'banking.kpi.spentThisMonth'
                    ? t('banking.common.vsLastMonth')
                    : t('banking.kpi.unrealisedPl')}
                </>
              )
            }
            /* Only the balance tile gets the curve. Four sparklines across a
               KPI row is four competing shapes and none of them is read; the
               one that earns it is the figure the curve is actually of. */
            trend={
              h.labelKey === 'banking.kpi.balance' ? curve.map((p) => p.balanceEur) : undefined
            }
            trendLabels={curve.map((p) => t.formatDate(`${p.month}-01`, 'monthYear'))}
            formatTrend={(value) => t.formatCurrency(value ?? 0, { notation: 'compact' })}
          />
        ))}
      </section>

      <div className="grid-2">
        <Panel
          title={t('banking.panel.accounts')}
          subtitle={t('banking.app.baseCurrency', { currency: BASE_CURRENCY })}
          actions={<Count value={totals.accountCount} />}
        >
          <awc-list
            label={t('banking.panel.accounts')}
            interaction-mode="navigation"
            list-style="segmented"
          >
            {summaries.map(({ account, transactionCount }) => (
              <awc-list-item
                key={account.id}
                type="link"
                href={withBase(route.account(account.id))}
                headline={account.nickname}
                lines="3"
                /* The overline carries the kind and the currency in words, so
                   the chips below repeat rather than solely carry them. */
                overline={`${t(account.kindKey)} · ${account.currency}`}
                supporting-text={t('banking.common.transactions', { count: transactionCount })}
                leading-icon={account.kind === 'vault' ? 'savings' : 'account_balance_wallet'}
              >
                <span slot="trailing" className="account-row__figures">
                  <Money value={account.balance} currency={account.currency} />
                  {/* The EUR twin only when it differs — printing "€4,218.64"
                      under "€4,218.64" is noise on the three EUR accounts. */}
                  {account.currency === BASE_CURRENCY ? null : (
                    <span className="muted">
                      <Money value={account.balanceEur} compact />
                    </span>
                  )}
                </span>
              </awc-list-item>
            ))}
          </awc-list>

          {/* The vault's progress, under the list it belongs to rather than as
              a sixth row — it is the same account, shown a second way. */}
          {summaries
            .filter(({ account }) => account.goalTarget !== null)
            .map(({ account }) => (
              <div key={account.id} className="budget-row">
                <div className="budget-row__head">
                  <span className="strong">{account.goalName}</span>
                  <span className="muted">
                    {t('banking.hint.vault', {
                      pct: t.formatPercent(account.goalFundedPct ?? 0, {
                        maximumFractionDigits: 0,
                      }),
                      target: t.formatCurrency(account.goalTarget ?? 0, { notation: 'compact' }),
                    })}
                  </span>
                </div>
                <VaultMeter fraction={account.goalFundedPct ?? 0} label={account.goalName ?? ''} />
              </div>
            ))}
        </Panel>

        <Panel
          title={t('banking.panel.balanceTrend')}
          subtitle={t('banking.common.showing', {
            shown: history.points.length,
            total: curve.length,
          })}
          actions={
            <awc-button-group
              ref={windowRef}
              variant="connected"
              selection-mode="single-select"
              required
              aria-label={copy.period}
              size="sm"
            >
              {BALANCE_WINDOWS.map((value) => (
                <awc-button
                  key={value}
                  value={String(value)}
                  selected={window === value || undefined}
                  aria-pressed={window === value}
                >
                  {t.formatNumber(value)} {copy.months}
                </awc-button>
              ))}
            </awc-button-group>
          }
        >
          <div className="overview-window" aria-live="polite">
            <span className="muted">{copy.change}</span>
            <strong>
              <Signed value={history.change} />
            </strong>
          </div>
          <AreaChart
            class="chart-md"
            series={[
              {
                id: 'balance',
                label: t('banking.kpi.balance'),
                data: history.points.map((p) => p.balanceEur),
              },
            ]}
            xAxis={{
              data: history.points.map((p) => t.formatDate(`${p.month}-01`, 'monthYear')),
              scale: 'category',
            }}
            valueFormatter={(value: number | null) =>
              t.formatCurrency(value ?? 0, { notation: 'compact' })
            }
            summary={t('banking.panel.balanceTrend')}
            curve="monotone"
            grid="horizontal"
          />
        </Panel>
      </div>

      <div className="grid-2">
        <Panel
          title={t('banking.panel.spending')}
          subtitle={t('banking.common.thisMonth')}
          actions={
            <awc-button variant="text" size="sm" href={withBase(route.analytics())}>
              {t('banking.action.viewAll')}
            </awc-button>
          }
        >
          <dl className="dl">
            <div>
              <dt>{t('banking.kpi.spentThisMonth')}</dt>
              <dd>
                <Money value={totals.spentThisMonthEur} />
              </dd>
            </div>
            <div>
              <dt>{t('banking.kpi.income')}</dt>
              <dd>
                <Money value={totals.incomeThisMonthEur} />
              </dd>
            </div>
            <div>
              <dt>{t('banking.kpi.netThisMonth')}</dt>
              <dd>
                <Signed value={totals.netThisMonthEur} />
              </dd>
            </div>
          </dl>

          <div className="budget-row">
            <div className="budget-row__head">
              <span>{t('banking.kpi.budgetUsed')}</span>
              <span className="strong">
                <Percent value={budget.usedPct} />
              </span>
            </div>
            {/* The overall meter takes the WORST status of the five, not an
                average: one category 15% over is the thing worth surfacing, and
                averaging it against four calm ones hides exactly that. */}
            <BudgetMeter
              fraction={budget.usedPct}
              status={
                totals.budgetOverCount > 0 ? 'over' : totals.budgetNearCount > 0 ? 'near' : 'under'
              }
            />
            <div className="budget-row__foot">
              <span>
                <Money value={budget.spent} compact /> / <Money value={budget.limit} compact />
              </span>
              {totals.budgetOverCount > 0 ? <span>{t('banking.budgetStatus.over')}</span> : null}
            </div>
          </div>
        </Panel>

        <Panel
          title={t('banking.panel.upcoming')}
          subtitle={t('banking.kpi.subscriptions')}
          actions={<Count value={totals.activeSubscriptionCount} />}
        >
          <awc-list
            label={t('banking.panel.upcoming')}
            interaction-mode="multi-action"
            list-style="segmented"
          >
            {charges.map((charge) => (
              <awc-list-item
                key={charge.subscriptionId}
                headline={charge.name}
                overline={t(charge.cadenceKey)}
                lines="2"
              >
                <span slot="leading">
                  <awc-avatar initials={charge.initials} size="small" />
                </span>
                <span slot="trailing" className="account-row__figures">
                  <Money value={charge.amountEur} />
                  <span className="muted">
                    <DateText value={charge.nextChargeDate} />
                  </span>
                </span>
              </awc-list-item>
            ))}
          </awc-list>
        </Panel>
      </div>

      <div className="grid-2">
        <Panel
          title={t('banking.panel.recent')}
          actions={
            <awc-button variant="text" size="sm" href={withBase(route.transactions())}>
              {t('banking.action.viewAll')}
            </awc-button>
          }
        >
          <awc-list
            label={t('banking.panel.recent')}
            interaction-mode="multi-action"
            list-style="segmented"
          >
            {recent.map((txn) => (
              <TransactionRow key={txn.id} txn={txn} />
            ))}
          </awc-list>
        </Panel>

        <Panel
          title={t('banking.panel.cards')}
          actions={
            <awc-button variant="text" size="sm" href={withBase(route.cards())}>
              {t('banking.action.viewAll')}
            </awc-button>
          }
        >
          <awc-list
            label={t('banking.panel.cards')}
            interaction-mode="navigation"
            list-style="segmented"
          >
            {cards.map((card) => (
              <awc-list-item
                key={card.id}
                type="link"
                href={withBase(route.cards())}
                headline={card.label}
                overline={t('banking.unit.endingIn', { last4: card.last4 })}
                supporting-text={`${t(card.kindKey)} · ${t(card.stateKey)}`}
                lines="3"
                leading-icon="credit_card"
              >
                {/* NO STATUS DOT HERE. `awc-status-dot` is absolutely
                    positioned and anchors to the bottom-end corner of a
                    positioned parent — it is built to sit on an avatar's rim,
                    not to stand in a row. Dropped in beside the chip it had no
                    anchor and floated off under it. It would also have been
                    saying nothing: the chip an inch away already reads
                    "Active" / "Frozen" / "Blocked" in the same colour. */}
                <span slot="trailing">
                  <CardStateChip state={card.state} />
                </span>
              </awc-list-item>
            ))}
          </awc-list>
        </Panel>
      </div>
    </Screen>
  );
}
