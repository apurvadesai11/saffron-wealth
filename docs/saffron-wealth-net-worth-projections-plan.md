# Net Worth Projections Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `/projections` page that projects net worth 100 years out from this year under three named scenarios. It is shown two ways, as a chart (actual history leading into the projection) and as a year-by-year table. Earned income stops at the target retirement age. Rental income continues for as long as its property is still in the user's accounts. Spending is drawn down after retirement, and each property grows at its own appreciation rate. The page says whether and when the money runs out.

**Architecture:**
- **Page:** a Server Component, built like `app/(app)/fire/page.tsx`. It reads the financial profile, the accounts, the balance-event history and the **full** transaction history.
- **Server-side reduction:** the existing `buildFireInputs`, plus what the FIRE page doesn't need: rental income, the properties with their appreciation rates, the remaining non-investable balance and the actual net-worth series. The result goes to a client component as a small `ProjectionPageState`.
- **Projection:** a pure function in `lib/projection.ts`, run client-side on every lever change.
- **What's persisted:** two new nullable columns (Tasks 1 and 2). There are no new API routes and no new npm dependency.

**Tech Stack:** Next.js 15 App Router, React 19, Prisma 5, Tailwind 3 theme tokens, Vitest + happy-dom + RTL, Playwright.

**Spec:** `docs/ROADMAP.md` §3 "Net worth projections", plus the decisions below, settled with the author before this plan was written.

## Decisions settled before planning

| Question | Decision |
|---|---|
| Where it lives | `/projections`, sidebar label "Projections", page heading "Net Worth Projections". The nav becomes three sections: tracking (Net Worth, Monthly Review, Transactions), **planning (Projections, FIRE)**, configuration (Financial Profile, Profile). FIRE moves into the planning section. |
| Why not on the Net Worth page | At a 100-year scale the actual history becomes a sliver, and the levers and scenarios would crowd the landing page. The "continuation of the existing chart" the roadmap asks for happens on the new page: actual history leads into the projection. |
| Formats | **Chart and table**, behind a Chart / Table toggle (Chart first). The table has one row per year (101 rows: this year through this year + 100), with year, age and net worth under each scenario. A short scenario summary table sits below both views. |
| Horizon | **100 calendar years from this year**, one point per year. It does not depend on age, so it runs past any lifespan, and both views show the age alongside the year. |
| Earned income | Salary, bonus, RSUs, ESPP, self-employment and "other" streams, after the effective tax rate, minus spending, plus the employer match, **until the target retirement age**. |
| Rental income | **Perpetual until its property is removed from the accounts.** A rental stream in the Financial Profile can name the `property` account it comes from (Task 2). It counts, before and after retirement, for the whole 100 years, while that property is **active**. Once the property is archived (removed on the Net Worth page), the stream counts for nothing. A rental stream that names no property is perpetual. Hiding a property from net worth does not stop its rent: hiding means "don't count its value", not "no longer owned". |
| Rental rule applies on FIRE too | The rule lives in `buildFireInputs`, so the FIRE page's gross and cash income also leave out rent from an archived property. That changes FIRE's numbers for anyone with such a stream. It is what keeps the two pages agreeing about the same working year, and rent from a property you no longer own is wrong on both. |
| Drawdown | From the target retirement age on, the yearly change to the investable portfolio is **counted rental income × (1 − tax) − spending**. With no rental income, that is −spending. No Social Security, no tax on withdrawals, no sequencing: that is roadmap #6, Retirement planning, which is the **next phase**. |
| Investment scenarios | Deterministic: **Conservative** (base real return − 2 points), **Base** (the real-return lever, defaulting to the profile's declared real return), **Optimistic** (base + 2 points). Only the investment return varies by scenario. |
| Engine | Deterministic compounding, not FIRE's historical windows. 1871–2025 has only ~56 complete 100-year windows, overlapping so heavily they amount to one or two independent paths, so percentile bands would look precise without being meaningful. |
| Real estate | Each `property` account grows at its own **appreciation rate**, a new nullable `Account.appreciationRatePct` set in the account edit modal (Task 1). The rate is **nominal** (confirmed with the author) and is converted to real with the profile's inflation rate: `(1 + a) / (1 + inflation) − 1`. A property without a rate is held flat in today's dollars. The rate is the user's data, entered on their own accounts. The code carries no state-by-state defaults. |
| Loans | Mortgages and other loans are held flat in today's dollars until Loan tracking (#5) adds rate and term. |
| Running out | The investable balance is floored at 0 each year. The first year it is floored is reported as "runs out in YYYY (age N)". |
| Units | **Today's dollars throughout.** No nominal view. |
| Levers | Real return (Base), annual spending, effective tax rate, target retirement age. Ephemeral, with "Reset to defaults". No saved scenarios. Appreciation rates and property links are not levers: they persist where they are edited. |

## Global Constraints

- Everything in the FIRE plan's Global Constraints applies: theme tokens only (`no-raw-colors.test.ts`), full-string Tailwind classes, `data-*` attributes for state that styling signals, money as `number` dollars via `roundToCent` / `formatUsd`, month keys sliced from strings, synthetic data only, and comments that explain why.
- **Synthetic rates and places in tests and docs.** Fixtures use appreciation rates like 3% and 4% and generic property names ("Rental duplex"). Don't use the author's real rates or name their states.
- **Percents vs fractions.** Levers, the stored appreciation rate and everything displayed are percents as typed (`5` means 5%). `lib/projection.ts` takes fractions. The conversion happens in exactly one place: `lib/projection-levers.ts`.
- **Year 0 is today's net worth.** At index 0, `investable + realEstate + otherNonInvestable` must equal `computeNetWorth(accounts).netWorth`, the number on the Net Worth card. A test pins this.
- The working-year contribution is FIRE's (`annualContribution` in `lib/fire-levers.ts`, decision 0017), and the step is FIRE's mid-year convention (decision 0015 §4): `P[k+1] = P[k]·(1 + r) + C·√(1 + r)`. A projection that disagrees with the FIRE page about the same working year is a bug.
- **Two schema changes, one migration each**, authored with `npm run db:migrate` against a scratch database and committed with their SQL (CLAUDE.md "Gotchas").

## Review Focus

1. **Spending above after-tax income while still working.** The contribution is negative, the portfolio can run out before retirement, and nothing may be `NaN`. → Task 3 test `"negative contributions before retirement can run out early"`.
2. **Already at or past the target retirement age.** Drawdown starts at index 0. → Task 3 test `"starts drawing down immediately at or past the retirement age"`.
3. **Rental income above retirement spending.** The retired contribution is positive, so the portfolio grows in retirement and never runs out. A floored balance can also grow again from rental income. → Task 3 tests `"rental income above spending grows the portfolio in retirement"` and `"a floored balance grows again only from new money"`.
4. **Rent from an archived property.** It must leave gross income, cash income (so the derived tax rate doesn't compare the bank with rent that stopped) and the retired contribution, on both pages. Re-saving a profile version that links an archived property must still work. → Task 2 tests `"keeps a rental link to an archived property on re-save"` and `"leaves out rent from an archived property"`.
5. **An appreciation rate below inflation.** 2% nominal at 3% inflation is about −0.97% real, so the property loses value in today's dollars. That is correct and must not be clamped. The assumptions panel shows each property's real rate, so it doesn't look like a bug. → Task 5 test `"a nominal rate below inflation is a negative real rate"`.
6. **A property that changes type.** `appreciationRatePct` only means something on a `property`. Changing the type away clears it, and the API rejects it on other types. A rental stream linked to an account that is no longer a `property` still counts (the account is active) but is flagged on the profile page. → Task 1 tests; Task 2 test `"flags a rental link to an account that is no longer a property"`.
7. **A Conservative return at or below 0.** With a 1% base, Conservative is −1%. `(1 + r)` stays positive. → Task 3 test `"handles a negative real return"`.
8. **The Optimistic line dwarfing the others** on a linear axis. The table view is the exact answer, so a flattened Conservative line costs nothing. Check this visually with a realistic fixture, and raise it with the author rather than switching to a log axis, which cannot show 0.
9. **Withdrawals and rental income continue past any lifespan.** That follows from the 100-calendar-year horizon. The age column makes it visible.

---

## File structure

| File | Responsibility |
|---|---|
| `prisma/schema.prisma`, `prisma/migrations/<ts>_account_appreciation_rate/` | `Account.appreciationRatePct Decimal(5,2)?` |
| `prisma/schema.prisma`, `prisma/migrations/<ts>_rental_income_property/` | `FinancialProfileIncome.propertyAccountId String?` → `Account`, `onDelete: SetNull` |
| `lib/types.ts` | `Account.appreciationRatePct`, `IncomeStream.propertyAccountId`; projection types |
| `lib/account-validation.ts`, `lib/accounts.ts`, `app/api/accounts/*` | Validate, persist and return the rate; clear it on a type change away from `property` |
| `components/AccountEditModal.tsx` | "Appreciation rate (%/yr)" field, shown for `property` only |
| `lib/financial-profile-validation.ts`, `lib/financial-profile-utils.ts`, `lib/financial-profile.ts` | Parse, compare and save the rental link; ownership and type check; property options |
| `components/IncomeStreamsEditor.tsx`, `app/(app)/financial-profile/page.tsx` | "Property" select on rental streams |
| `lib/fire-inputs.ts` | Leave out rent from archived properties |
| `lib/projection.ts` | Pure: one scenario's year-by-year path, run-out detection |
| `lib/projection-levers.ts` | Pure: default levers, percent → fraction, scenario returns, real appreciation, `runScenarios` |
| `lib/projection-inputs.ts` | Pure: `buildProjectionInputs` |
| `components/TaxRatePrompt.tsx` | Extracted from `FireCalculatorClient.tsx`, shared by both pages |
| `components/ProjectionChart.tsx` | SVG: actual history (solid) and three scenario lines (dashed); year + age axis |
| `components/ProjectionYearTable.tsx` | The year-by-year table: 101 rows |
| `components/ProjectionScenarioTable.tsx` | Scenario summary: return, at retirement, peak, runs out, final year |
| `components/ProjectionAssumptions.tsx` | Assumptions panel, including each property's rates and each rental stream's status |
| `components/ProjectionsClient.tsx` | Lever state, Chart / Table toggle, empty states, composition |
| `app/(app)/projections/page.tsx` | RSC: session, reads, `buildProjectionInputs` |
| `lib/nav-config.ts` | Three sections, new item and icon |
| `e2e/projections.spec.ts`, `e2e/net-worth.spec.ts`, `e2e/financial-profile.spec.ts` | End-to-end |
| `docs/decisions/0018-…`, `docs/decisions/0019-…`, `docs/decisions/README.md`, `docs/ROADMAP.md`, `README.md`, `CLAUDE.md` | Records and docs |

---

### Task 1: Appreciation rate on property accounts

**Files:**
- Modify: `prisma/schema.prisma`, `lib/types.ts`, `lib/account-validation.ts`, `lib/accounts.ts`, `app/api/accounts/route.ts`, `app/api/accounts/[id]/route.ts`, `components/AccountEditModal.tsx`
- Create: the migration
- Test: `lib/account-validation.test.ts`, `app/api/accounts/__tests__/route.test.ts` and `id.test.ts`, `components/AccountEditModal.test.tsx`

**Behaviour:**
- `appreciationRatePct Decimal(5,2)?`, nullable, with no default. Null means "not set", which the projection treats as flat in real terms.
- It is converted to `number` in the query layer like `balance`.
- Validation:
  - range −10 to 20 (an annual rate outside that is a typo)
  - rounded to hundredths with `roundToHundredths`, as the profile does
  - allowed only when the account's (new) type is `property`
- A `PATCH` that changes the type away from `property` sets the rate to null in the same update.
- Setting or changing the rate writes no balance event.
- **Modal:** the field sits under the balance, shown only for `property`, labelled "Appreciation rate (%/yr)", with the hint "Nominal, before inflation. Leave blank to hold its value in today's dollars."

- [ ] **Step 1: Schema and migration.** `createdb saffron_migrate_check`, then `npm run db:migrate` against it, then check the round-trip with `migrate deploy` + `migrate status` on a freshly dropped copy.
- [ ] **Step 2: Write the failing tests.**
  - validation: accepts 3 and −1.5; rejects 25, a non-number, and any rate on a `brokerage`
  - `POST` a property with 4 → returns 4
  - `PATCH` property → brokerage → the rate is null
  - `PATCH` the rate only → no new `AccountBalanceEvent`
  - cross-user `PATCH` is rejected
  - modal: the field appears for `property` and not for `checking`; it submits the rate
- [ ] **Step 3–4:** implement, then run `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** (`Add an appreciation rate to property accounts`).

### Task 2: Link rental income to its property

**Files:**
- Modify: `prisma/schema.prisma`, `lib/types.ts`, `lib/financial-profile-validation.ts`, `lib/financial-profile-utils.ts`, `lib/financial-profile.ts`, `components/IncomeStreamsEditor.tsx`, `app/(app)/financial-profile/page.tsx`, `lib/fire-inputs.ts`
- Create: the migration
- Test: `lib/financial-profile-validation.test.ts`, `lib/financial-profile-utils.test.ts`, `app/api/financial-profile/__tests__/route.test.ts`, `components/IncomeStreamsEditor.test.tsx`, `lib/fire-inputs.test.ts`

**Behaviour:**
- **Schema:** `FinancialProfileIncome.propertyAccountId String?`, a relation to `Account` with `onDelete: SetNull`. Accounts are archived rather than deleted, so this only matters for a hard delete, and losing the link is better than losing the income row.
- **Type:** `IncomeStream.propertyAccountId: string | null`.
- **Parser:** accepts the field only on `kind: "rental"`, and sends null for every other kind.
- **`profileInputsEqual`:** includes it, so linking a stream is an edit and an unchanged re-save is still a no-op (decision 0013).
- **Save:** `saveFinancialProfile` checks each link the way it checks contribution targets: it must be the user's account and of type `property`, archived included, so a version that names an archived property can be re-saved. A failure throws `InvalidReferenceError` on `incomeStreams.N.propertyAccountId`.
- **Options:** `propertyAccountOptions(active, archived, referenced)` mirrors `contributionAccountOptions`. It returns active properties, plus archived ones only when the current version names them, and an active account that is no longer a `property` only when named, marked ineligible.
- **Editor:** a rental stream gets an optional "Property" select. An empty value means "None (counts indefinitely)". An archived property reads "<name> (removed)", and an ineligible one is flagged "no longer a property".
- **`buildFireInputs`:** a rental stream whose `propertyAccountId` is an **archived** account is left out of `grossIncome` and `cashIncome`. Active properties, hidden or not, and unlinked streams count. It already receives `archivedAccounts`, so there is no new read.

- [ ] **Step 1: Schema and migration**, as in Task 1.
- [ ] **Step 2: Write the failing tests.**
  - parser: a link on a `rental` stream is kept; on a `salary` stream it becomes null
  - `profileInputsEqual`: differs when only a link changes
  - route: linking to another user's property → 400 on that field; linking to a `brokerage` → 400
  - `"keeps a rental link to an archived property on re-save"`
  - editor: the select appears only for rental streams; an archived option reads "(removed)"
  - `"flags a rental link to an account that is no longer a property"`
  - `buildFireInputs`: `"leaves out rent from an archived property"` (gross and cash income both drop by its amount); `"keeps rent from a hidden property"`; `"keeps an unlinked rental stream"`
- [ ] **Step 3–4:** implement, then run `npm test`. Expected: PASS. Existing FIRE tests pass unchanged, because their fixtures have no links.
- [ ] **Step 5: Commit** (`Link rental income to its property and stop it when the property is removed`).

### Task 3: Projection engine

**Files:**
- Create: `lib/projection.ts`
- Modify: `lib/types.ts`
- Test: `lib/projection.test.ts`

**Interfaces:**

```ts
// Fractions and real dollars. Index k is the end of year k; index 0 is today.
export interface ProjectionRunInput {
  startInvestable: number;
  realReturn: number;           // fraction
  workingContribution: number;  // per year before retirement; may be negative
  retiredContribution: number;  // per year from retirement on: counted rental after tax − spending
  retirementIndex: number;      // first year index with no earned income; 0 = already retired
  properties: { value: number; realAppreciation: number }[]; // fraction; may be negative
  otherNonInvestable: number;   // loans and anything else, held flat
  years: number;                // 100
}

export interface ProjectionPoint {
  index: number;
  investable: number;           // never below 0
  realEstate: number;
  otherNonInvestable: number;
  netWorth: number;             // the sum of the three
}

export interface ProjectionRun {
  points: ProjectionPoint[];    // length years + 1
  runsOutAtIndex: number | null; // first index where investable was floored to 0
  peak: ProjectionPoint;
}
```

**Behaviour:** for year `k → k+1`:
- the contribution is `workingContribution` if `k < retirementIndex`, otherwise `retiredContribution`
- `P[k+1] = max(0, P[k]·(1 + r) + C·√(1 + r))`
- each property's value is `value·(1 + realAppreciation)^(k+1)`

A floored balance grows again only from new positive money. A floor means that year's spending was not fully met, and the run reports the first such year.

- [ ] **Step 1: Write the failing tests.**
  - `"index 0 is today"`.
  - `"compounds a working year with a mid-year contribution"`: 300,000 at 5% with 69,000 → `points[1].investable` ≈ `300_000 * 1.05 + 69_000 * Math.sqrt(1.05)`.
  - `"switches to the retired contribution at the retirement index"`.
  - `"runs out at zero"`: 100,000, 0% return, already retired, −48,000 → 52,000, 4,000, 0 at index 3; `runsOutAtIndex === 3`.
  - `"rental income above spending grows the portfolio in retirement"`.
  - `"a floored balance grows again only from new money"`.
  - `"negative contributions before retirement can run out early"`.
  - `"starts drawing down immediately at or past the retirement age"`.
  - `"each property compounds at its own real rate"`: 400,000 at 0.01 and 300,000 at −0.005 → `realEstate` at index 10 = `400_000·1.01^10 + 300_000·0.995^10`.
  - `"handles a negative real return"`.
  - `"returns years + 1 points"`.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5: Commit** (`Add the net worth projection engine`).

### Task 4: Projection inputs

**Files:**
- Create: `lib/projection-inputs.ts`
- Modify: `lib/types.ts`
- Test: `lib/projection-inputs.test.ts`

**Interfaces:**

```ts
export interface ProjectionProperty {
  id: string;
  name: string;
  value: number;
  appreciationRatePct: number | null; // nominal, as stored
}

export interface ProjectionRentalStream {
  label: string | null;
  annualAmount: number;
  propertyName: string | null;   // null when unlinked
  counted: boolean;              // false when the linked property is archived
}

export interface ProjectionInputs {
  fire: FireInputs;                // output of buildFireInputs (already excludes stopped rent)
  rentalIncome: number;            // gross annual, counted rental streams only
  rentalStreams: ProjectionRentalStream[]; // every rental stream, for the assumptions panel
  properties: ProjectionProperty[]; // active, not hidden, type `property`
  otherNonInvestable: number;      // netWorth − investable − Σ property values
  startYear: number;               // asOf's local calendar year
  actualSeries: NetWorthPoint[];   // computeNetWorthSeries, as on the Net Worth page
}

export type ProjectionPageState =
  | { state: "ready"; inputs: ProjectionInputs }
  | { state: "no-profile" }
  | { state: "no-spending" };
```

`buildProjectionInputs({ profile, accounts, archivedAccounts, transactions, asOf, cpi, actualSeries })` calls `buildFireInputs` and passes its `no-profile` / `no-spending` states through. It decides "counted" with the **same** helper `buildFireInputs` uses (export it from `lib/fire-inputs.ts`), so the two can't drift.

- [ ] **Step 1: Write the failing tests.**
  - `"splits net worth into investable, properties and the rest"`: brokerage 250,000, card 2,000, property 500,000 at 3%, mortgage 300,000 → investable 248,000, one property at 500,000, other non-investable −300,000.
  - `"year 0 equals the Net Worth card"`, including a hidden property and an uncategorized account.
  - `"rental income counts linked-active and unlinked streams only"`: three rental streams (linked active, linked archived, unlinked) → the sum of the first and third; `rentalStreams` lists all three with `counted` set.
  - `"passes the empty states through"`.
  - `"startYear comes from local calendar fields"`.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5: Commit** (`Build projection inputs from the FIRE inputs and net worth`).

### Task 5: Levers and scenarios

**Files:**
- Create: `lib/projection-levers.ts`
- Modify: `lib/fire-levers.ts` (export `stretchToInclude`; extract after-tax arithmetic if needed so it isn't copied)
- Test: `lib/projection-levers.test.ts`

**Interfaces:**

```ts
export interface ProjectionLevers {
  realReturnPct: number;               // Base scenario; default profileRealReturnPct
  annualSpending: number;              // default fire.spending.annualSpending
  effectiveTaxRatePct: number | null;  // default as FIRE's defaultLevers
  targetRetirementAge: number;         // default fire.targetRetirementAge
}

export const SCENARIO_SPREAD_PCT = 2;
export type ProjectionScenario = "Conservative" | "Base" | "Optimistic";

export function defaultProjectionLevers(inputs: ProjectionInputs): ProjectionLevers;
export function retirementIndex(age: number, targetRetirementAge: number): number; // max(0, ceil(target − age))
export function scenarioRealReturn(levers: ProjectionLevers, s: ProjectionScenario): number;
export function realAppreciation(nominalPct: number | null, inflationPct: number): number; // null → 0
export function retiredContribution(inputs: ProjectionInputs, levers: ReadyProjectionLevers): number;
export function runScenarios(inputs: ProjectionInputs, levers: ReadyProjectionLevers): Record<ProjectionScenario, ProjectionRun>;
export function projectionLeverRanges(inputs, defaults, current): Record<keyof ProjectionLevers, LeverRange>;
```

**Behaviour:**
- **Working contribution:** FIRE's `annualContribution`. Its gross already includes counted rental income.
- **Retired contribution:** `rentalIncome × (1 − tax) − annualSpending`. The employer match stops with the salary.
- **Inflation:** comes from `fire.profileInflationPct`. There is no inflation lever.
- **Ranges:**
  - real return −2 to 10 (step 0.1)
  - spending as FIRE's
  - tax 0–60 (step 0.5)
  - retirement age from the current age to 80 (step 1)
  - all stretched to include the default and current value

- [ ] **Step 1: Write the failing tests.**
  - `"defaults come from the profile and the spending baseline"`.
  - `"scenarios are base minus and plus two points"`: 5 → 0.03 / 0.05 / 0.07.
  - `"a nominal rate below inflation is a negative real rate"`: 2 at 3 → ≈ −0.0097.
  - `"an unset appreciation rate is zero real"`.
  - `"the retired contribution keeps rental income and drops the match"`.
  - `"the working contribution matches the FIRE page"`.
  - `"retirement index rounds up a part year and is never negative"`.
  - `"defaults the tax rate to 0 when the profile declares no income"`.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5: Commit** (`Add projection levers, scenarios and real appreciation`).

### Task 6: Projection chart

**Files:**
- Create: `components/ProjectionChart.tsx`
- Test: `components/ProjectionChart.test.tsx`

Hand-rolled SVG like `NetWorthChart` / `FireChart`:
- The x-axis runs from the first actual point to `startYear + 100`.
- Actual history is one solid line.
- Each scenario is a dashed line from today on, with `data-scenario="conservative|base|optimistic"`.
- Vertical markers show today and the retirement year.
- Labels show the year, with the age beneath it.
- A run-out point gets a marker with `data-runs-out="true"`.
- The y-axis is linear (Review Focus 8).
- Colours are existing chart tokens; add one for both themes only if none fits.

- [ ] **Step 1–4:** tests (three scenario paths plus one actual path; last label `startYear + 100`; run-out marker only where a scenario runs out; renders with an empty actual series), fail, implement, pass.
- [ ] **Step 5: Commit** (`Add the projection chart`).

### Task 7: Year table, scenario summary, assumptions, shared tax prompt

**Files:**
- Create: `components/ProjectionYearTable.tsx`, `components/ProjectionScenarioTable.tsx`, `components/ProjectionAssumptions.tsx`, `components/TaxRatePrompt.tsx`
- Modify: `components/FireCalculatorClient.tsx` (import the extracted prompt)
- Test: one colocated `*.test.tsx` per new component

**Year table:**
- One row per year, index 0–100. Columns: Year, Age, Conservative, Base, Optimistic (net worth, `formatUsd`).
- The retirement-year row has `data-retirement-year="true"` and a "Retirement" marker.
- A cell whose scenario's investable balance is 0 has `data-ran-out="true"`. Its net worth still shows, since property and loans remain.
- The header stays visible while scrolling.

**Scenario summary:** one row per scenario. Columns: real return, net worth at retirement, peak (and year), runs out ("Lasts past YYYY" or "YYYY (age N)"), net worth in `startYear + 100`.

**Assumptions panel:** where each default came from, as on FIRE, and in plain words:
- "Earned income stops at your retirement age."
- One line per rental stream:
  - linked to an active property: "<label>: $X a year from <property>, for as long as you own it"
  - unlinked: "<label>: $X a year, indefinitely (not linked to a property)", with a link to `/financial-profile`
  - linked to an archived property: "<label>: not counted, because <property> has been removed"
- "After retirement, your spending is withdrawn each year, less rental income. Social Security and taxes on withdrawals are not modeled yet."
- One line per property: "<name>: N% a year, M% after inflation." A property with no rate reads "no appreciation rate set; held at today's value", with a link to `/net-worth`.
- "Loans are held at today's balance."
- "All figures are in today's dollars."

**TaxRatePrompt:** a move, not a rewrite. The FIRE tests pass unchanged.

- [ ] **Step 1–4:** tests, fail, implement, pass. Include:
  - `"the year table has 101 rows ending in startYear + 100"`
  - `"marks the retirement year"`
  - `"marks ran-out cells"`
  - `"says 'Lasts past 2126' when a scenario never runs out"`
  - `"lists each property's nominal and real rate"`
  - `"says when a rental stream is not counted because its property was removed"`
- [ ] **Step 5: Commit** (`Add the projection tables and assumptions, and share the tax prompt`).

### Task 8: Page, client and nav

**Files:**
- Create: `components/ProjectionsClient.tsx`, `app/(app)/projections/page.tsx`
- Modify: `lib/nav-config.ts`, `components/Sidebar.test.tsx`
- Test: `components/ProjectionsClient.test.tsx`

**Page:** `getSession`, then in parallel `getCurrentFinancialProfile`, `listAccounts`, `listArchivedAccounts`, `listAccountsForSeries`, `listBalanceEventsForSeries`, and `listTransactions(userId)` with **no** `from`. Then `computeNetWorthSeries`, `MONTHLY_CPI` (server-only) and `buildProjectionInputs`.

**Client behaviour:**
- The empty states link to `/financial-profile` and `/transactions`, as on FIRE.
- `TaxRatePrompt` is shown when there's no tax rate. A submitted rate becomes part of the defaults; it is not shared with FIRE.
- When ready, three headline cards show the Base scenario:
  - net worth at retirement (year and age)
  - "Money lasts": "Past YYYY" or "Runs out in YYYY (age N)", with `data-state="lasts|runs-out"`
  - net worth in `startYear + 100`
- Then the four sliders (`FireLeverSlider`) and "Reset to defaults".
- Then the **Chart / Table** toggle (`role="tab"`, `aria-selected`, `data-state`; Chart selected by default) with the chosen view, then the scenario summary and the assumptions panel.
- `runScenarios` is memoized on the levers. Both views read the same runs.

**Nav:** `NAV_SECTIONS` becomes three arrays:
- `[Net Worth, Monthly Review, Transactions]`
- `[Projections, FIRE]`
- `[Financial Profile, Profile]`

The Projections icon is a trending-up line in the existing 24×24 stroke style.

- [ ] **Step 1: Write the failing tests** with a synthetic fixture: age 35, target 50, investable 300,000, a "Rental duplex" property at 500,000 with a 4% rate, a mortgage of 300,000, a 12,000 rental stream linked to the duplex, spending 48,000, gross 150,000, tax 25, match 4,500, real 5%, inflation 3%.
  - `"pre-fills from the inputs"`: today's net worth reads `formatUsd(500_000)`.
  - `"switches between chart and table"`: Table → 101 rows. Chart → the SVG returns.
  - `"retirement-age slider moves the retirement card and the marked table row"`.
  - `"raising spending can make the money run out"`.
  - `"reset restores the defaults"`.
  - `"asks for the tax rate when it can't be derived"`.
  - `"empty states link to the page that fixes them"`.
  - Sidebar: Projections appears, and Projections and FIRE share a section.
- [ ] **Step 2–4:** fail, implement, `npm test && npm run lint && npm run typecheck` pass.
- [ ] **Step 5: Commit** (`Add the net worth projections page`).

### Task 9: E2E, decision records and docs

**Files:**
- Create: `e2e/projections.spec.ts`, `docs/decisions/0018-net-worth-projections-deterministic-100-years.md`, `docs/decisions/0019-rental-income-ends-with-its-property.md`
- Modify: `e2e/net-worth.spec.ts`, `e2e/financial-profile.spec.ts`, `e2e/visual.spec.ts` (add `/projections` in both views), `docs/decisions/README.md`, `docs/ROADMAP.md`, `README.md`, `CLAUDE.md`

- [ ] **Step 1: E2E.**
  - **Net Worth:** edit a property, set an appreciation rate of 3, reload, and the rate is still there.
  - **Financial Profile:** add a rental stream, link it to a seeded property, save, reload, and the link is still there.
  - **Projections:** seed an `rsu` stream (so the tax prompt always appears) and a 12,000 rental stream linked to a property at 400,000 with a 4% rate. Also seed a brokerage at 250,000 and a card at 2,000. Then:
    - navigate via the "Projections" nav link
    - enter 25 as the tax rate
    - today's net worth and three scenario rows are visible
    - the Table tab shows a row for `startYear + 100`
    - the assumptions panel counts the rental stream
    - archive the property on Net Worth, return, and the panel says it is not counted
    - "Reset to defaults" restores a moved slider

    `afterEach` cleans up the profile versions and accounts.
- [ ] **Step 2: Decision records.**
  - **0018:** deterministic ±2-point scenarios, and why 100-year windows don't support bands; 100 calendar years; earned income stops at the retirement age; the retired contribution is counted rent after tax minus spending; per-property nominal appreciation deflated by the profile's inflation, null meaning flat real, the user's data rather than a state table in code; loans held flat; the investable floor at 0. Under rejected alternatives: the Net Worth chart, a nominal view, a built-in state rate table.
  - **0019:** rental income is perpetual until its linked property is archived; unlinked streams are perpetual; hiding doesn't stop rent; the rule lives in `buildFireInputs` so both pages agree. Under rejected alternatives: "any active property means all rent counts" (wrong with more than one property), and an end date on the income stream (duplicates what archiving already says).
- [ ] **Step 3: Docs.**
  - **ROADMAP:** #3 shipped, with a "what shipped / left for later" note. The next phase is **#6, Retirement planning**.
  - **README and CLAUDE.md:** the shipped list, the layout tree, both new columns in the persistence notes, a short "Architecture: Net worth projections" section, the rental rule in "Architecture: FIRE calculator", and the E2E list.
- [ ] **Step 4: Run** `npm run lint && npm run typecheck && npm test && npm run test:e2e`. Expected: all pass.
- [ ] **Step 5: Commit** (`Add net worth projections E2E and docs`).

---

## Left for later

- **Retirement planning (#6), the next phase:**
  - Social Security
  - tax on withdrawals
  - taxable → traditional → Roth sequencing and RMDs
  - spending that changes in retirement
- **A planned future sale:** a sale year on a property that, in the projection, stops its rent and moves its equity into the investable portfolio. Today a sale is modeled by archiving the property once it happens. Planning one ahead belongs with Real estate detail (#7).
- **Saved scenarios.**
- **Projected vs. actual:** overlay a projection made from an older profile version on what happened. This needs `getFinancialProfileAsOf`, which the roadmap assigned to #3. It moves here because it has nothing to show until a year of profile history exists.
- **Loans** stop being flat once Loan tracking (#5) exists.
