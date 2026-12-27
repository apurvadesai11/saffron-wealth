# Saffron Wealth — Roadmap

**Last updated:** 2026-12-27 · **Current version:** v0.6

This is the sequenced source of truth for what gets built next. `README.md` describes what
exists today; this file describes what doesn't yet and in what order. When the two disagree,
the README is stale — fix it.

## How to read this

Three horizons, ordered by what unblocks what rather than by calendar date (this is a personal
project; dates would be fiction):

- **Now** — the active tier. Everything here unblocks something in Next.
- **Next** — the payoff tier. This is where the app stops being a tracker and starts being a planner.
- **Later** — real, wanted, not yet load-bearing.

Each item names its **prerequisite** where it has one, so the ordering is checkable rather than
asserted.

---

## Shipped

| Module | What it covers |
|---|---|
| **Auth foundation** | Email/password + Google OAuth, password reset, session management, rate limiting, audit log |
| **Monthly Budget** | Per-category monthly targets, Auto-Set from 12-month averages, color-coded progress, 80%/100% threshold alerts |
| **Cashflow forecast** | Budgeted income/expenses, projected net, per-category spend-rate extrapolation to month-end |
| **Transactions** | Add/delete, six-way filtering, server-side paging, Monarch CSV import with stable-ID dedup |
| **Net Worth** (Phases 1–3) | 12 account types across 5 buckets, current net worth, over-time chart with range selector, archive/restore, Monarch balance-history backfill |
| **Dark mode** | Light / System / Dark on the profile page, defaulting to the OS. Every colour is a theme token, so a new component gets both themes for free |
| **Financial Profile** (#1) | Declared planning inputs on `/financial-profile`: typed income streams, current and retirement age, real return / withdrawal / inflation assumptions, filing status, employer match, per-account contribution targets. Append-only dated versions |
| **FIRE calculator** (#4) | `/fire`: FI number, investable-portfolio progress, years to FI and Coast FI replayed against every rolling stretch of US market history since 1871 (five scenarios, percentile-band chart), spending baseline from the full transaction history in today's dollars, and sliders for the levers. Read-only; nothing persisted |
| **Net worth projections** (#3) | `/projections`: net worth for 100 calendar years from this year in three deterministic scenarios (declared real return −2 / ±0 / +2 points), as a chart that continues from the actual history and as a year-by-year table. Properties grow at their own appreciation rate, rental income runs until its property is archived, spending is drawn down after the retirement age, and the page says whether and when the money runs out. Two nullable columns; levers are not saved |

**Where that leaves us:** tracking is solid, all first-class financial data is persisted, and
the Financial Profile has two readers: the FIRE calculator turns the declared inputs, the
accounts and the full spending history into a years-to-FI answer, and net worth projections run
the same inputs 100 years forward. Everything below is about extending that to the rest of the
plan — holdings, loans, and a real drawdown.

---

## Now

### 1. Financial Profile — ✅ shipped (v0.4)

Plan: `docs/saffron-wealth-financial-profile-plan.md`. Decisions:
`docs/decisions/0013-financial-profile-append-only-versions.md`,
`docs/decisions/0014-age-anchored-to-its-own-date.md`.

What shipped, against what this item asked for:

- **Income** — not one salary figure but a list of typed streams (salary, bonus, RSUs, ESPP,
  rental, self-employment, interest & dividends, other), each gross-annual with how it's paid.
  The kind is what lets #3/#4 separate earned from passive income later.
- **Age** — the user types their *current age*; it's stored as an anchor (age + the instant it
  was true) and derived forward, and the anchor only moves when the age is corrected (0014).
  No birth date is stored.
- **Target retirement age, expected real return, safe withdrawal rate, inflation** — required,
  with no pre-filled defaults.
- **Optional** — filing status, employer match (% of contributions up to % of salary), and
  annual contribution targets per cash / investment / retirement account.
- **Effective dating** — every changing save inserts a complete dated version; an unchanged save
  writes nothing (0013).

**Left for later:** a `getFinancialProfileAsOf(userId, date)` reader. Nothing reads an old
version yet: net worth projections (#3) shipped without one. The first thing that will is a
projected-vs-actual overlay, listed under #3; every version it will read is already being kept.

### 2. Investment holdings

Accounts in the Investments and Retirement buckets carry a **balance only**. That's enough for
net worth and nothing else. A Boglehead-oriented app that can't tell you your asset allocation
is missing its own thesis.

- Positions under an account: ticker, shares, cost basis, acquisition date
- Derived asset allocation across the portfolio (not per account — allocation is a household-level
  question)
- Allocation drift vs. a target, which is the actual Boglehead action trigger
- Unrealized gain/loss

**Prerequisite:** none — this is additive to the existing `Account` model.

**Scope discipline:** no live price feed in the first pass. Manual share counts with a manual
price refresh keeps the dependency surface at zero and still answers the allocation question.
A quote provider can come later without a data-model change.

---

## Next

### 3. Net worth projections — ✅ shipped (v0.6)

Plan: `docs/saffron-wealth-net-worth-projections-plan.md`. Decisions:
`docs/decisions/0018-net-worth-projections-deterministic-100-years.md`,
`docs/decisions/0019-rental-income-ends-with-its-property.md`.

**What shipped**

- **Where:** its own page, `/projections`, in a new "planning" nav section with FIRE. It is
  not on the Net Worth chart: at a 100-year scale the actual history would become a sliver.
  The actual history leads into the projection on the new page's chart.
- **Horizon and views:** 100 calendar years from this year, as a Chart / Table toggle (one table
  row per year, with the age beside it) and a scenario summary below both.
- **Scenarios:** Conservative / Base / Optimistic at the declared real return −2 / ±0 / +2
  points. Deterministic compounding, not historical windows, because 100-year windows don't
  support bands (0018).
- **Earned income:** FIRE's contribution formula until the target retirement age (0017).
- **Rental income:** a rental stream in the Financial Profile can name its property. It counts
  until that property is archived, an unlinked stream is perpetual, and hiding a property does
  not stop its rent. The rule sits in `buildFireInputs`, so FIRE and projections agree (0019).
- **Real estate:** each property grows at its own nominal appreciation rate, a new field on
  `property` accounts, less inflation. A property without a rate, and all loans, are held flat
  in today's dollars.
- **Drawdown:** from the retirement age on, the portfolio changes each year by counted rent
  after tax, minus spending. The page reports the first year the portfolio is spent.
- **Levers:** real return, annual spending, effective tax rate and retirement age, with Reset
  to defaults. They are not saved. The tax rate is asked for on the same terms as on FIRE.

**Left for later**

- **Retirement planning (#6), the next phase:** Social Security, tax on withdrawals,
  taxable → traditional → Roth sequencing and RMDs, and spending that changes in retirement.
- **A planned future sale:** a sale year on a property that stops its rent and moves its equity
  into the investable portfolio. Today a sale is modeled by archiving the property once it
  happens; planning one ahead belongs with Real estate detail (#7).
- **Saved scenarios.**
- **Projected vs. actual:** overlay a projection made from an older profile version on what
  happened. This needs `getFinancialProfileAsOf`, which was assigned to this item and moves
  here: there is nothing to show until a year of profile history exists.
- **Loans** stay flat until Loan tracking (#5) gives them a rate and a term.

### 4. FIRE calculator — ✅ shipped (v0.5)

Plan: `docs/saffron-wealth-fire-calculator-plan.md`. Decisions:
`docs/decisions/0015-fire-recentred-historical-sequences.md`,
`docs/decisions/0016-fire-spending-baseline.md`,
`docs/decisions/0017-fire-savings-from-profile-income.md`.

What shipped, against what this item asked for:

- **Savings rate** — the yearly contribution is the Financial Profile's declared gross income after
  an effective tax rate, less spending, plus the employer match (0017); the income is not a figure
  read off income transactions. The tax rate is pre-filled from
  what reached the bank when the history supports it and asked for otherwise. The savings-rate
  slider is a view of spending: raising it lowers spending, and the FI number with it.
- **FI number** — annual spending ÷ safe withdrawal rate. Spending is the average over every
  complete month of history, in today's dollars, with big one-offs spread over their useful life (0016).
- **Progress to FI** — the *investable* portfolio (cash, investments, retirement, less credit-card
  debt; no property or mortgage) as a share of the FI number. That is deliberately narrower than net worth.
- **Years to FI** — not a point estimate. Every complete rolling stretch of US stock and bond
  history since 1871 is replayed, recentred to the declared return, giving five scenarios and a
  percentile-band chart (0015).
- **Coast FI** — the portfolio needed today to reach the FI number by the target age without
  saving more, and the same historical replay for when that is crossed.
- **Sensitivity** — sliders for savings rate, tax rate, nominal return, inflation, withdrawal rate
  and stock allocation recompute everything live, with "Reset to defaults". Overrides are not saved.

**Left for later:** accumulation only — drawdown, Social Security and tax on withdrawal belong to
#6. Without holdings (#2) the allocation is one stock/bond slider for the whole portfolio, not the
user's actual mix. There is no side-by-side sensitivity grid.

### 5. Loan tracking

**Prerequisite:** rate and term fields on debt accounts.

`credit_card` and `loan_mortgage` accounts are currently just balances that happen to count
against net worth.

- Interest rate, term, and payment amount on debt accounts
- Amortization schedule and payoff date
- Interest paid to date and projected total interest
- Extra-payment what-ifs — the "invest vs. pay down the mortgage" question, which is a live
  Boglehead debate and worth answering with the user's own numbers

---

## Later

### 6. Retirement planning
**Prerequisite:** #1, #3, #4.
Withdrawal sequencing that respects account type (taxable → traditional → Roth), RMD modeling,
Social Security estimates, and the tax drag each choice implies. The account taxonomy already
distinguishes Traditional from Roth, which is the hard part of the data model.

### 7. Real estate detail
Purchase price, cost basis, capital improvements, market value vs. equity, and a link between a
`property` account and the `loan_mortgage` account that encumbers it. Today a property is one
number.

### 8. Cashflow reports
Multi-month and annual cashflow trends. The current Cashflow tab forecasts the month you're
standing in; this is the retrospective, multi-period view.

### 9. Goals
Named goals with target amounts and dates, linked to accounts or budget categories. Listed here
rather than in Next because the FIRE number is the goal that matters most, and #4 delivers it
without a general goals framework.

### 10. Budget expansion
- **Quarterly / semi-annual / annual periods** — `BudgetPeriod` in `lib/types.ts` and the period
  helpers in `lib/budget-utils.ts` already support these; only the UI doesn't expose them. Cheap.
- Cross-month carryover (rollover)
- Budget templates / recommended budgets

### 11. Alert delivery and persistence
Alerts are in-app only, and dismissals live in React state and reset on reload. Push/email
delivery plus a persisted dismissal record. Low stakes, hence low placement.

---

## Explicitly not doing

Recording these so they don't get re-litigated:

- **Direct bank aggregation** (Plaid and similar) — Monarch CSV export is the ingest path.
  Aggregation means credentials, ongoing cost, and a much larger security surface for a personal
  app that already has a working import.
- **Multi-currency** — single currency until there's a reason.
- **Multi-user / household sharing** — every model is scoped by `userId`, so this stays possible,
  but it isn't a goal.
- **Tax filing or tax-optimization engine** — retirement planning (#6) models tax *drag* on
  withdrawal decisions. It does not become tax software.
- **Commercial / multi-tenant productization** — this is a personal project built to learn and to
  be relied on by its author.

---

## Dependency summary

```
#1 Financial Profile ──┬──> #3 Net worth projections ──┐
                       ├──> #4 FIRE calculator ────────┼──> #6 Retirement planning
#2 Investment holdings ┘                               ┘

#5 Loan tracking     (independent — needs rate/term fields only)
#7 Real estate       (independent)
#8 Cashflow reports  (independent)
#10 Budget periods   (independent — data model already supports it)
```

Financial Profile was the single unlock for the entire planning tier, and it has shipped, with the
FIRE calculator (#4) and net worth projections (#3) built on it. Retirement planning (#6) is the
next phase: it replaces the projection's simple drawdown. Investment holdings (#2) is the
remaining item in Now; it would replace the calculator's single stock/bond slider with the real
allocation.
