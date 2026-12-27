# Saffron Wealth — Project Context

A context file for future Claude sessions working on Saffron Wealth. The repo
`README.md` covers the same ground at a higher level; this file goes deeper on
architecture, auth, conventions, and gotchas.

---

## Part 1 — Product

### Purpose

A **personal project** built to learn vibe coding and practice software-building
skills end-to-end. Stretch goal: build it well enough and securely enough that
the author can rely on it as their own primary personal-finance tool.

It's not a commercial product. Architectural decisions should weigh "good
learning + good craft" alongside (sometimes ahead of) "minimum viable scope."

### Mission

**Make it easy to manage and grow personal wealth.**

### Goal

Provide the tooling and insights to **achieve financial goals** — concrete
decisions, course-corrections, and visibility, not just dashboards.

### Philosophy

Rooted in two financial worldviews:

- **Boglehead philosophy** — low-cost passive investing, broad diversification,
  long time horizon, ignore short-term noise.
- **FIRE** (Financial Independence / Retire Early) — high savings rate, lifestyle
  inflation discipline, optimizing the gap between earn and spend so capital
  compounds.

When a product decision involves a tradeoff (e.g. complexity vs. signal,
short-term reward vs. long-term clarity), bias toward the choice a Boglehead /
FIRE-minded user would respect.

### Product surface (intended, full vision)

The app is intended to grow into an integrated personal-wealth platform:

- Net worth tracking (Phase 1 shipped; see below)
- Transaction management
- Budgets (shipped; see below)
- Cashflow reports
- Investment tracking
- Real estate tracking
- Loan tracking
- Net worth projections (shipped; see below)
- FIRE calculator
- Retirement planning

**`docs/ROADMAP.md` is the sequenced source of truth** for the order this gets
built in and why. The list above is the unordered vision; the roadmap names the
prerequisites. The declared financial inputs that blocked projections, FIRE, and
retirement planning now live in the Financial Profile (not on `User` — see
"Architecture: Financial Profile"). Update the roadmap when scope moves, not this list.

### What's shipped right now (v1 scope)

The first feature delivered against the vision is the **Monthly Budget** module.
PRD: `docs/saffron-wealth-monthly-budget-prd.md`.

The second is **Net Worth Phase 1** — accounts + the current net worth number.
Plan: `docs/saffron-wealth-net-worth-phase1-plan.md`. It is the **first real
financial-data persistence** in the app (see the table below) and is deliberately
scoped to exclude the net-worth-over-time graph and the Monarch CSV import,
which are later phases (named in the plan so the data model doesn't need to
change to support them).

User-visible v1 capabilities:

- **Pre-commitment monthly budgets** per income & expense category.
- **Auto-Set All Budgets** — populate every category from its 12-month
  historical average in one click; only shown when there are still unbudgeted
  categories.
- **Color-coded progress bars**
  - Expense: green (<80%) → yellow (≥80%) → red (≥100%) → deep-red (>100%).
  - Income (inverse model): red (<50%) → orange (≥50%) → yellow (≥80%) →
    green (≥100%).
- **Threshold alerts** at 80% and 100% of expense budgets, in-app only, behind
  a bell icon in the top nav. Each alert shows category, %, remaining $, and
  days left in month. Alerts reset automatically when a budget increase drops
  spend back below a previously-fired threshold (FR-19).
- **Monthly Review widget** with Cashflow / Budget tabs (Cashflow first and
  default) and a shared month navigator with a Today button. Earned / Spent /
  Net summary cards pinned above tab content. Each Cashflow category row links
  to the Transactions page filtered to that category and month.
- **Transactions** screen (separate route) with add/edit/delete, filter by type,
  category (a searchable multi-select dropdown), date range, amount range, and
  free-text search; rows are divided by month.
- **Net Worth** screen (separate route, persisted) — Total Assets / Total
  Liabilities / Net Worth summary; accounts grouped by bucket (Cash,
  Investments, Retirement, Real Estate, Debt); add / edit (incl. changing
  type) / archive an account. Net-worth-over-time chart (hand-rolled SVG,
  3M/6M/YTD/1Y/3Y/5Y/10Y/MAX) above the summary cards. Archived accounts
  shown in a collapsed "Archived accounts" group, excluded from totals, with a
  Restore action. "Hide from Net Worth" keeps an account in its bucket (with a
  closed-eye icon) but out of every total and the chart's whole history.
  Sections collapse from their headings, and accounts reorder within a section
  by drag-and-drop (`Account.sortOrder`, saved by `PUT /api/accounts/order`). A property
  carries an optional nominal appreciation rate (`Account.appreciationRatePct`, %/yr),
  edited in the account modal and read by the projections page.
- **Financial Profile** screen (`/financial-profile`, persisted, append-only
  versions) — income as typed streams (salary, bonus, RSUs, ESPP, rental, …),
  current and target retirement age, real return / safe withdrawal / inflation
  assumptions, and optionally filing status, employer match, and per-account
  contribution targets. A rental stream can name the property it comes from
  (`propertyAccountId`). Read by the FIRE calculator (roadmap #4) and the projections page
  (#3); retirement planning (#6) is the next consumer.
- **FIRE Calculator** screen (`/fire`, read-only, nothing persisted) — years to
  financial independence and Coast FI as a spread: the user's plan replayed
  against every rolling stretch of US stock/bond history since 1871, reported
  as five scenarios (Best to Worst) with a percentile-band chart. Pre-filled
  from the Financial Profile, the investable accounts and the full transaction
  history, with sliders for savings rate, tax rate, nominal return, inflation,
  withdrawal rate and stock allocation, an assumptions panel, and Reset to
  defaults. See "Architecture: FIRE calculator".
- **Net Worth Projections** screen (`/projections`, read-only, nothing persisted) —
  net worth 100 calendar years out in three deterministic scenarios (declared real
  return -2 / 0 / +2 points), as a chart that continues from the actual history or as a
  year-by-year table, with a scenario summary, an assumptions panel and four levers
  (real return, spending, tax rate, retirement age). Properties grow at their own
  appreciation rate, rental income runs until its property is archived, and the page says
  whether and when the money runs out. See "Architecture: Net worth projections".
- **Profile** screen — name/email edit, password change, avatar upload, single
  & global sign-out.
- **Authentication** — full email/password + Google OAuth sign-in, password
  reset by email, session management.

### What's intentionally out of v1

From the PRD:
- Cross-month budget carryover (rollover).
- Budget templates / recommended budgets.
- Goal-linked budget automation.
- Quarterly / semi-annual / annual budget periods (the **data model already
  supports these** — see `BudgetPeriod` in `lib/types.ts` and the period
  helpers in `lib/budget-utils.ts`; the UI just doesn't expose them yet).
- Push / email notifications for alerts (in-app only in v1).

### Persistence: what's real vs. mock

| Domain                                | Persisted? | Where                                              |
|--------------------------------------- |----------- |--------------------------------------------------- |
| Users, sessions, OAuth accounts        | ✅ Postgres | `prisma/schema.prisma` (`User`, `Session`, `OAuthAccount`) |
| Password reset tokens                  | ✅ Postgres | `PasswordResetToken` (stored only as SHA-256 hash) |
| Failed login attempts                  | ✅ Postgres | `FailedLogin`                                      |
| Audit events                           | ✅ Postgres | `AuthEvent`                                        |
| Profile pictures                       | ✅ Vercel Blob (prod) / `public/uploads/avatars` (dev) | `lib/auth/picture-storage.ts` |
| **Accounts**                            | ✅ Postgres | `Account` model (soft-deleted via `archivedAt`) — `lib/accounts.ts` |
| **Property appreciation rate**          | ✅ Postgres | `Account.appreciationRatePct` (`Decimal(5,2)?`, nominal %/yr, `property` accounts only; cleared when the type changes away) |
| **Rental stream → property link**       | ✅ Postgres | `FinancialProfileIncome.propertyAccountId` (nullable, `onDelete: SetNull`) |
| **Account balance history**             | ✅ Postgres | `AccountBalanceEvent` — append-only; `asOf` (the balance's own date) + `recordedAt` (write time). Backfilled by the Monarch balance-history import; drives the Net Worth chart via `lib/net-worth-history.ts` |
| **Financial profile**                   | ✅ Postgres | `FinancialProfile` + `FinancialProfileIncome` + `FinancialProfileContribution` — append-only versions, `lib/financial-profile.ts` |
| **Categories**                         | ✅ Postgres | `Category` (soft-deleted via `archivedAt`) — `lib/categories.ts` |
| **Transactions**                       | ✅ Postgres | `Transaction` — `lib/transactions.ts`              |
| **Budgets**                            | ✅ Postgres | `Budget` — `lib/budgets.ts`                        |
| **FIRE calculator levers**             | ❌ In-memory | React state in `FireCalculatorClient` — the page is read-only; overrides are ephemeral by design |
| **Projection levers**                  | ❌ In-memory | React state in `ProjectionsClient` — read-only page, ephemeral like the FIRE levers |
| **Alert dismissals**                   | ❌ In-memory | React state in `AppProvider` — resets on reload, low-stakes (just re-shows a dismissed alert) |

Net Worth Phase 1 + Phase 2a (this) cover all first-class financial data —
see "Architecture: Accounts / Net Worth" and "Architecture: financial-data
hydration" below. `MOCK_CATEGORIES` / `MOCK_TRANSACTIONS` / `MOCK_BUDGETS` in
`lib/mock-data.ts` still exist but are **test-fixture data only** now (used by
`renderWithApp` and the E2E fixture) — production never falls back to them
(the `(app)` layout always passes real, possibly empty, arrays). Phase 2b
(Monarch transaction import) and Phase 3 (balance-history import +
net-worth-over-time chart) are now **shipped** — see
`docs/saffron-wealth-net-worth-phase2-3-plan.md`.

---

## Part 2 — Technical

### Stack

| Layer            | Choice                                                                 |
| ---------------- | ---------------------------------------------------------------------- |
| Framework        | Next.js 15 (App Router, Server Components by default)                  |
| Language         | TypeScript (strict mode, `paths: { "@/*": ["./*"] }`)                  |
| UI               | React 19, Tailwind CSS 3 (no component library)                        |
| ORM / DB         | Prisma 5 on Postgres 16                                                |
| Password hashing | Argon2id via `@node-rs/argon2` (m=64MB, t=3, p=4)                      |
| Email            | Resend (no-ops to console when API key is absent)                      |
| Rate limiting    | Upstash Redis with in-memory fallback                                  |
| File storage     | Vercel Blob in prod; `public/uploads/avatars` in dev                   |
| Image processing | `sharp` (resize → 512×512 WebP, EXIF stripped) + `file-type` MIME-sniff |
| Unit tests       | Vitest + happy-dom + Testing Library                                   |
| E2E              | Playwright (Chromium, dedicated port 3100)                             |
| Deployment       | Vercel (cron jobs declared in `vercel.json`)                           |
| Lint             | ESLint flat config extending `next` + `next/core-web-vitals`           |

No state library (Zustand/Redux). No form library. No validation library
(Zod) — validation is hand-rolled in `lib/auth/validation.ts` to match the
existing house style in `TransactionForm` and `BudgetEditModal`.

### Top-level layout

```
app/
  layout.tsx               Root layout — fonts, metadata. No AppProvider here — see below.
  layout.tsx               Root layout — fonts, metadata, <html data-theme> from the sw_theme cookie
  globals.css              Tailwind layers + body/form-field base styles (colours come from tokens)
  error.tsx                Next.js error boundary
  (app)/                   Auth-gated route group
    layout.tsx             getSession() gate + fetches categories/transactions/budgets and
                            wraps children in AppProvider (financial-data hydration)
    monthly-review/page.tsx  Monthly Review (SummaryCards + MonthlyReviewWidget)
    transactions/page.tsx  Transactions list + filters + add form
    net-worth/page.tsx     Net Worth summary + account management (RSC; real Postgres).
                            The landing page: next.config.ts redirects / here
    financial-profile/page.tsx  Financial Profile (RSC; current version + account options → client form)
    projections/page.tsx   Net worth projections (RSC; accounts + balance events + full history → buildProjectionInputs → client). Read-only, no API route
    fire/page.tsx          FIRE calculator (RSC; full history → buildFireInputs → client). Read-only, no API route
    profile/page.tsx       Account / password / picture / sessions
  (auth)/                  Unauthed route group
    layout.tsx
    login/page.tsx
    register/page.tsx
    password-reset/page.tsx
    password-reset/[token]/page.tsx
  api/
    auth/{login,register,logout,logout-all,me}/route.ts
    auth/password-reset/{request,confirm}/route.ts
    auth/oauth/google/{start,callback}/route.ts
    profile/route.ts                  Read & PATCH profile
    profile/change-password/route.ts
    profile/picture/route.ts
    profile/__tests__/                Integration tests for /api/profile/*
    accounts/route.ts                 GET (list) + POST (create) — real Postgres
    accounts/[id]/route.ts            PATCH (update) + DELETE (soft-delete/archive)
    accounts/order/route.ts           PUT — one section's drag-and-drop order
    accounts/__tests__/                Integration tests for /api/accounts/*
    transactions/route.ts             POST (create) — real Postgres
    transactions/[id]/route.ts        PATCH (edit the five form fields) + DELETE
    transactions/__tests__/           Integration tests for /api/transactions/*
    budgets/route.ts                  PUT — batch upsert (one manual edit or Auto-Set All)
    budgets/__tests__/                Integration tests for /api/budgets/*
    financial-profile/route.ts        PUT — save the whole profile as a new version (or no-op)
    financial-profile/__tests__/      Integration tests, incl. concurrency and derived-age no-op
    cron/sweep-sessions/route.ts      Daily — expired sessions + reset tokens
    cron/sweep-audit-events/route.ts  Weekly — audit log retention
components/
  Sidebar.tsx, SidebarNavItem.tsx, TopHeader.tsx, SummaryCards.tsx
  MonthlyReviewWidget.tsx, MonthNavigator.tsx
  BudgetCategoryList.tsx, BudgetCategoryRow.tsx, BudgetProgressBar.tsx
  BudgetEditModal.tsx, CashflowCard.tsx
  AlertsButton.tsx, AlertBanner.tsx, AlertPanel.tsx
  TransactionForm.tsx, TransactionList.tsx, TransactionFilters.tsx, TransactionEditModal.tsx,
  CategoryMultiSelect.tsx
  NetWorthClient.tsx, NetWorthSummaryCards.tsx, AccountBucketGroup.tsx,
  AccountRow.tsx, AccountEditModal.tsx
  FinancialProfileClient.tsx, IncomeStreamsEditor.tsx, ContributionTargetsEditor.tsx
  FireCalculatorClient.tsx, FireChart.tsx, FireLeverSlider.tsx, FireAssumptions.tsx,
  FireScenarioTable.tsx, TaxRatePrompt.tsx (shared by FIRE and projections)
  ProjectionsClient.tsx, ProjectionChart.tsx, ProjectionYearTable.tsx,
  ProjectionScenarioTable.tsx, ProjectionAssumptions.tsx
  ThemeSelector.tsx                   Light / System / Dark control on the profile page
  *.test.tsx                          RTL unit tests colocated with each component
  __tests__/test-utils.tsx            renderWithApp + category fixtures
  __tests__/contrast.ts               Contrast arithmetic, resolving token classes via lib/theme-tokens.ts
  __tests__/no-raw-colors.test.ts     Backstop: no raw hues, arbitrary colours, or misspelled tokens
  auth/
    AuthCard.tsx, AuthFormError.tsx, AvatarFallback.tsx,
    GoogleSignInButton.tsx, PasswordStrengthHint.tsx, ProfilePictureUploader.tsx
lib/
  types.ts                 Domain types — Category, Transaction, Budget, Account, etc.
  budget-utils.ts          Pure business logic — period bounds, spend calc, alerts, projections
  account-utils.ts         Pure business logic — bucket/type taxonomy, net-worth math
  account-validation.ts    Hand-rolled validators + body parsers for /api/accounts
  accounts.ts              Prisma query layer for Account/AccountBalanceEvent (server-only)
  categories.ts            Query layer: listCategories + seedDefaultCategories (no API route —
                            read via RSC hydration, written only at registration / Phase 2b import)
  transactions.ts          Query layer for Transaction (server-only); UTC-safe date <-> string helpers
  transaction-validation.ts  Hand-rolled validators, POST body parser, and GET query-param parser for /api/transactions
  budgets.ts               Query layer: listBudgets + saveBudgets (batch upsert, server-only)
  budget-validation.ts     Hand-rolled validators + body parser for PUT /api/budgets
  financial-profile.ts     Query layer: getCurrentFinancialProfile + saveFinancialProfile (server-only)
  financial-profile-utils.ts  Pure: income/frequency/filing taxonomy, ageOn, profileInputsEqual
  financial-profile-validation.ts  Pure: parseFinancialProfileBody + parseNumberInput — shared by
                            the route AND the client form
  fire-inputs.ts           Pure: investable portfolio, take-home, derived tax rate, buildFireInputs → FirePageState
  fire-spending.ts         Pure: CPI restatement, recurrence test, spending baseline (amortized one-offs)
  fire-levers.ts           Pure: default levers, FI / Coast FI numbers, savings-rate coupling — the
                            percent → fraction boundary
  fire-simulation.ts       Pure: blend, recentre, historical windows, scenarios, chart bands (fractions, real $)
  projection.ts            Pure: one scenario's year-by-year path, run-out detection (fractions, real $)
  projection-levers.ts     Pure: default levers, scenario returns, real appreciation, runScenarios — the
                            percent → fraction boundary
  projection-inputs.ts     Pure: buildProjectionInputs → ProjectionPageState
  market-history-data.ts   Generated: ANNUAL_REAL_RETURNS (1871 on) + MARKET_HISTORY_SOURCE — client-safe
  cpi-data.ts              Generated: MONTHLY_CPI (1970-01 on) — imported by the fire page only
  db-errors.ts             InvalidReferenceError — cross-user FK reference caught by query layers
  app-context.tsx          AppProvider — hydrated from Postgres by app/(app)/layout.tsx (see below)
  mock-data.ts             Test-fixture data only (renderWithApp, E2E fixture) — not read in production
  theme-tokens.ts          Colour tokens for light and dark; tailwind.config.ts builds the CSS variables from it
  theme.ts                 sw_theme cookie: parse/serialize, preference → data-theme
  use-alert-state.ts       Derives currently-active alerts (used by sidebar bell + widget)
  nav-config.ts            Sidebar nav item registry (icons + labels + routes)
  prisma.ts                PrismaClient singleton (avoids dev hot-reload leaks)
  auth/                    See "Auth subsystem" below
prisma/
  schema.prisma            Auth models + Account/AccountBalanceEvent + Category/Transaction/Budget
                            (db-push managed, no migration file — see Gotchas)
  migrations/20260430043115_init_auth/migration.sql
proxy.ts                   Next.js middleware (re-exported from middleware.ts)
proxy.test.ts              Unit tests for proxy
middleware.ts              `export { proxy as default, config } from "./proxy"`
e2e/                       Playwright tests + worker-scoped auth fixture (incl. sw_csrf cookie)
docs/saffron-wealth-monthly-budget-prd.md   Monthly Budget PRD + Implementation Log
docs/saffron-wealth-net-worth-phase1-plan.md   Net Worth Phase 1 plan (Accounts + page) — shipped
docs/saffron-wealth-net-worth-phase2-3-plan.md Phase 2b (Monarch import) + Phase 3 (graph) — shipped; v2 records the validated export schemas and 15 build-time rulings
docs/saffron-wealth-financial-profile-plan.md  Financial Profile (roadmap #1) — shipped
docs/saffron-wealth-fire-calculator-plan.md  FIRE calculator (roadmap #4) — shipped
docs/saffron-wealth-net-worth-projections-plan.md  Net worth projections (roadmap #3) — shipped
scripts/fetch-blocklist.mjs   Refreshes lib/auth/blocklist-data.ts
scripts/build-market-history.py  Shiller ie_data.xls → lib/market-history-data.ts + lib/cpi-data.ts (see "Architecture: FIRE calculator")
.githooks/pre-push         Runs lint + typecheck + unit tests before every push
.github/workflows/ci.yml   GitHub Actions: lint, build, unit, e2e (Playwright)
vercel.json                Vercel cron schedule
```

### Architecture: routing + auth gate

Two cooperating layers protect `(app)/*`:

1. **`proxy.ts` (Edge middleware)** — Edge runtime can't run Prisma, so the
   middleware does a cheap **shape check** on the session cookie (regex against
   the base64url token pattern). If absent/malformed → redirect to `/login`
   with a `?next=` param. It also issues the **CSRF double-submit cookie**
   (`sw_csrf`) on auth pages, because Next.js 15 Server Components can read
   but not write cookies.

2. **`app/(app)/layout.tsx` (Server Component, `async`)** — Calls
   `getSession()` from `lib/auth/server.ts` inside a `try`/`catch`, treating
   any throw or `null` return as "no session" → `redirect("/login")`. This
   does the **real DB-backed validation**. A forged cookie that happens to
   match the regex passes the proxy but is rejected here. A transient DB
   outage logs users out (fail closed) rather than leaking pages. This
   double-gate is explicitly tested in `e2e/auth-middleware.spec.ts`
   (forged-cookie tests).

The matcher in `proxy.ts` lets through Next internals, `/api/auth/*`,
`/api/cron/*`, the favicon, and the `/saffron.*` brand image. Cron endpoints
self-authenticate via `CRON_SECRET` (Bearer header) so they don't need the
middleware.

Auth page paths (`/login`, `/register`, `/password-reset`, …) are matched but
not gated — the middleware just ensures the CSRF cookie is set before the page
renders.

### Architecture: financial-data hydration (`lib/app-context.tsx`)

`AppProvider` lives in `app/(app)/layout.tsx` now (there is no `app/providers.tsx`
— it was removed; `(auth)` pages never call `useApp()`, so wrapping only the
`(app)` tree is correct and avoids provisioning financial data for the login/
register/reset flows). The `(app)` layout is an `async` Server Component: it
fetches `listCategories` / `listTransactions` / `listBudgets` for the session
user in parallel and passes the results as `AppProvider`'s `seedCategories` /
`seedTransactions` / `seedBudgets` props — the client never re-fetches on
first paint.

**Transactions are hydrated in a bounded window, not in full.** The layout
passes `listTransactions(userId, { from: getHydrationWindowStart(new Date()) })`
— the first of the month 13 months back, derived from the same
`HISTORICAL_LOOKBACK_PERIODS` constant `getHistoricalAverage` reads. Everything
AppProvider's consumers compute (current-period spend, alerts, cashflow, and
that 12-period lookback) lives inside it. An unbounded read put a
Monarch-sized history — thousands of rows, megabytes of RSC payload — on every
authenticated navigation.

The window's lower bound is exposed as `transactionsFrom` (null means
unbounded), and `ensureTransactionsFrom(from)` extends it backwards, fetching
only the gap below the current start via `GET /api/transactions`, paging on
`nextCursor`, de-duping by id, and leaving the window untouched on failure.
**Any consumer that reads a period possibly older than `transactionsFrom` must
check it before concluding the period is empty** — an unhydrated month and a
month with no spending are indistinguishable otherwise, and reporting the
second when the first is true is a wrong number about someone's money.
`MonthlyReviewWidget` is the worked example: navigating before the window
requests it and renders a loading state.

The Transactions page does **not** read this array for its rows. It queries
`GET /api/transactions` directly (server-side filtering on date range, type,
categories, amount range, and a description/merchant/category-name search,
with cursor paging), because the window can't answer a filter that reaches
further back than it does. Its starting filter comes from the URL, under the
API's own parameter names (`filtersFromSearchParams` / `filtersToSearchParams`
in `components/TransactionFilters.tsx`), which is how Monthly Review links into
it. It reads the URL once; the controls don't write back to it.

State slices:

- `transactions`, `budgets` — hydrated from Postgres, then mutated locally on
  each successful API call (see below)
- `categories` — a plain prop, not stateful; there is no create/edit/delete UI
  for categories yet (only registration-time seeding and, later, Phase 2b's
  import upsert-by-name touch this table)
- `dismissedKeys` — unchanged: in-memory only, lifted to context so the
  sidebar `AlertsButton` and `MonthlyReviewWidget` share it

**Mutations are async and hit real API routes**, mirroring the
`NetWorthClient` pattern from Phase 1 (`readCsrfCookie()` + `CSRF_HEADER_NAME`,
branch on `!res.ok || !data.ok`, update local state from the response):

- `addTransaction` → `POST /api/transactions`
- `deleteTransaction` → `DELETE /api/transactions/[id]`
- `saveBudgets(entries)` → `PUT /api/budgets` — **always a batch**, even for a
  single manual edit, so there's one upsert call and one source of truth for
  the resulting list whether it's `MonthlyReviewWidget`'s `handleSave` (one
  entry) or `handleAutoSetAll` (many). There is no `setBudgets` setter exposed
  anymore — budgets can only change through `saveBudgets`.

**Test-only `offline` prop.** Component tests (`renderWithApp`) still need
mutations to update state *synchronously*, with no network — existing tests
assert on the result immediately after a click with no `waitFor`. Rather than
mock `fetch` everywhere, `AppProvider` takes an `offline?: boolean` prop
(always `true` via `renderWithApp`, never set in production) that makes
`addTransaction` / `deleteTransaction` / `saveBudgets` mutate local state
directly instead of calling the API. This is the same seed-prop pattern
already used for test fixture injection, just extended slightly — the branch
is unreachable in production because nothing else passes it.

`AppProvider`'s `seedCategories` / `seedTransactions` / `seedBudgets` fall back
to `MOCK_*` only when omitted entirely, which never happens in production (the
`(app)` layout always passes real arrays) — this fallback exists purely so a
stray test that forgets to seed doesn't crash, not as a feature.

### Architecture: alert logic

Alerts are **derived state**, not accumulated state. `lib/use-alert-state.ts`
runs `useMemo` over `(categories, budgets, transactions, dismissedKeys)` and
returns the set of currently-active alerts.

Implications:

- FR-19 reset (alert disappears when budget increase drops spend below
  threshold) is automatic — there's nothing to clear.
- The "alert fires once per month" guarantee is maintained by tracking
  **dismissed** keys (`${categoryId}-${periodKey}-${threshold}`), not
  **fired** keys. A budget edit that moves spend back across a threshold
  calls `clearDismissedThresholds()` so the alert is eligible to re-appear
  on a future cross.
- Replaced an earlier `useEffect` + accumulator pattern that triggered the
  React 19 `react-hooks/set-state-in-effect` lint and had a missing-dep bug.

### Architecture: forward-compatible budget periods

`BudgetPeriod = 'monthly' | 'quarterly' | 'semi-annual' | 'annual'`.

Only `monthly` is exposed in the UI today, but **all helpers in
`lib/budget-utils.ts` accept the full union**:

- `getPeriodBounds(date, period)` → `[start, end]`
- `getPeriodKey(date, period)` → `"2026-01"`, `"2026-Q1"`, `"2026-H1"`, `"2026"`
- Alert records key off this string, so adding quarterly support is an
  activation, not a schema migration.

`getHistoricalAverage` only implements `monthly` today — extending it is one
of the obvious "easy second slice" opportunities.

### Architecture: Accounts / Net Worth (`lib/accounts.ts`, `lib/account-utils.ts`)

Net worth is **only ever computed from accounts** — `computeNetWorth` in
`lib/account-utils.ts` never touches `transactions`. This keeps Net Worth
decoupled from the mock budget/transaction system; it's the one place in the
app with real per-user Postgres persistence for financial data.

**Two-level taxonomy.** Every `Account.type` (a fixed string enum enforced in
the app layer, not a DB enum — mirrors `CategoryType`/`BudgetPeriod`) belongs to
exactly one `AccountBucket`: `cash`, `investments`, `retirement`,
`real_estate`, `debt`. Only the `debt` bucket is a liability
(`isLiability(bucket)`); everything else is an asset. `computeNetWorth` sums
assets, sums liabilities, and subtracts.

**Two sign conventions, and they are not the same one.**

- `Account.balance` is the value in its bucket's **natural direction**: what
  you hold for an asset, what you **owe** for a debt. A $5k card balance is
  `5000`, not `-5000`.
- `AccountBalanceEvent.balance` is the account's **signed contribution to net
  worth**: negative reduces it. That same $5k owed is `-5000`.

Either can legitimately be negative. An overdrawn checking account is an asset
at `-50`; a card carrying a statement credit is a debt at `-500`, meaning the
issuer owes *you*. Nothing clamps them — `validateBalance` enforces only the
column's magnitude, and `describeAccountBalance` renders a credited debt
balance as "$500.00 credit" rather than an ambiguous "-$500.00" inside a group
labelled Debt.

The event convention is deliberately type-independent: `computeNetWorthSeries`
never reads `account.type`, so **an account changing bucket cannot retroactively
reinterpret history already written**. The writers apply the bucket once, at
write time. The one exception is explicit and lives in `updateAccount`: a
`PATCH` whose new type crosses the asset/liability line negates that account's
existing events in a single `UPDATE`, because the user is asserting the account
was always that kind of thing.

**The import never re-types an existing account.** When a stored bucket
disagrees with the sign of an imported final balance, that surfaces as a
`typeConflict` on the resolve result and a "Type disagreements" block in the
import preview; the user decides. This replaced an earlier rule ("the imported
sign overrides the stored type"), which claimed the institution's sign was
ground truth but wasn't: `guessAccountType` only consults the sign on its
negative branch, so a card-named account with a credited balance re-guessed
straight back to `credit_card` and the override changed nothing in exactly the
case it existed for. Where it did fire, it overwrote a type the user had set.

**Soft-delete, not hard-delete.** "Deleting" an account (`archiveAccount` in
`lib/accounts.ts`, called by `DELETE /api/accounts/[id]`) sets `archivedAt`
rather than removing the row. `listAccounts` filters `archivedAt: null`.
Balance history is preserved so a future net-worth-over-time graph can still
reflect an account that's since been archived. This convention was recovered
from an earlier, uncommitted persistence experiment found live in the dev
database (which used `archivedAt` on `Account`/`Category`) — adopted
deliberately to stay consistent with that prior design.

**Hidden from net worth is a separate flag, not a kind of archive.**
`Account.hiddenFromNetWorth` is the owner saying "track this, don't count it"
(a joint or managed-for-someone account). Unlike archiving, it has no date and
isn't windowed: `computeNetWorth`, `groupAccountsByBucket`'s `bucketTotal` and
`computeNetWorthSeries` all skip the account outright, so its whole history
leaves the chart and the chart's last point still equals the card. The account
stays listed in its bucket. Toggling it (`PATCH { hiddenFromNetWorth }`) writes
no balance event.

**Balance history is append-only and silent.** `AccountBalanceEvent` gets one
row when an account is created (opening balance) and one more **only when a
`PATCH` actually changes `balance`** — editing name/type/institution alone
does not append a row (a type change that crosses buckets re-signs the
existing rows instead — see above). The balance-history import backfills this
table in bulk, and `lib/net-worth-history.ts` turns it into the Net Worth
chart's series. `AccountBalanceEvent.userId` is denormalized
(not just derived via `accountId`) to support per-user history queries without
a join, and to keep a future pivot to `SetNull`-on-delete (if the graph needs
to show since-deleted accounts) a config change rather than a migration.

**Money: `Decimal(14,2)` in Postgres, `number` on the wire.** `lib/accounts.ts`
converts every `Decimal` to a JS `number` via `.toNumber()` before it leaves
the query layer (`Prisma.Decimal` otherwise serializes to a JSON *string*,
which would silently break `.toFixed()` call sites). This keeps `Account`
consistent with the rest of the app's dollars-as-`number` money model, while
storing balances exactly (no float rounding) with far more headroom than the
`amountCents` `Int` convention from the same earlier experiment would have
allowed for large values like real estate or retirement balances.

**No `AppProvider` involvement.** Unlike budgets/transactions/categories,
accounts are **not** seeded into or read from the mock `AppProvider` context.
`app/(app)/net-worth/page.tsx` is a Server Component that calls `listAccounts`
directly and hands the result to the client component `NetWorthClient`, which
owns local state and mutates via `/api/accounts` — the same self-contained
persisted-page pattern as `app/(app)/profile/page.tsx`.

**Schema changes go through migrations.** This was `db push` through the Net
Worth phases, which left `Account`/`AccountBalanceEvent`/`Category`/
`Transaction`/`Budget` with no migration at all — `migrate deploy` built a
database the app could not run against. The `add_financial_domain` migration
captured that drift, the dev DB was baselined onto both migrations with
`migrate resolve --applied`, and CI now runs `migrate deploy` + `migrate
status`. Edit `schema.prisma`, run `npm run db:migrate` to author the
migration, and commit the generated SQL with the schema change.

### Architecture: Financial Profile (`lib/financial-profile*.ts`)

The declared planning inputs. Deliberately **not** columns on `User`: they are
assumptions that change, and projections computed from last year's need to stay
explicable.

**Append-only versions.** Each save that changes anything inserts a complete
`FinancialProfile` row with the next `version` (and fresh income / contribution
child rows); nothing is updated in place. The current profile is the highest
version. An unchanged save writes nothing and returns `changed: false`. Saves
take a per-user `pg_advisory_xact_lock` before reading the latest version, so
two tabs saving at once produce consecutive versions rather than a unique-
constraint 500. See `docs/decisions/0013-financial-profile-append-only-versions.md`.

**Age is an anchor, not a current value.** The user types their current age;
it's stored as `anchoredAge` + `ageAnchoredAt` (its own date — *not*
`effectiveAt`), and `ageOn(profile, date)` derives the age at any instant.
Never read `anchoredAge` as today's age. A save whose age equals the derived
one carries the previous anchor forward; only a different number re-anchors.
Anchoring to each version's date instead froze the age for anyone who edits
more than once a year — the final review caught it. The form sends
`ageOn(profile, now)` when its age field is untouched, so a page left open
across the anniversary doesn't read as a correction. See
`docs/decisions/0014-age-anchored-to-its-own-date.md`.

**One parser, both sides.** `parseFinancialProfileBody` is pure and runs in the
client form before sending as well as in the route. It rounds percents and
amounts with `roundToHundredths` — on the number's decimal text, half away
from zero — because that's what Postgres does to a scale-2 numeric, and
`Math.round(x * 100) / 100` disagrees on values like 3.255. Without that, an
identical re-save would compare unequal to what was stored.

**Contribution targets** reference `Account` and must point at a cash,
investment, or retirement account the user owns — archived ones included, so a
version saved before an archive can still be re-saved. The page offers archived
accounts only when the current version names them.

**Not built yet:** a reader for an *old* version (`getFinancialProfileAsOf`).
Roadmap #3 is its first consumer.

### Architecture: FIRE calculator (`lib/fire-*.ts`, `components/Fire*.tsx`)

Roadmap #4; plan `docs/saffron-wealth-fire-calculator-plan.md`. **Read-only:** no
API route, no schema change, nothing persisted — the levers are React state.

**Data flow.** `app/(app)/fire/page.tsx` is an async RSC. It reads the current
financial profile, active *and* archived accounts, and the **full** transaction
history (`listTransactions(userId)` with no `from` — *not* `AppProvider`'s
13-month window, which can't answer a baseline that averages every complete
month). `buildFireInputs` (`lib/fire-inputs.ts`, pure) reduces them to a
`FirePageState`: `no-profile` or `no-spending` (each renders a link to the page
that fixes it), or `ready` with a small `FireInputs`. Only that crosses to
`FireCalculatorClient`, which holds the levers in `useState` and replays history in
`useMemo`, so a slider move recomputes on the client with no round trip. The page
does not use `AppProvider`.

**The percent/fraction boundary lives in `lib/fire-levers.ts`.** Levers, the
profile and everything displayed are percents as typed (`5` means 5%).
`lib/fire-simulation.ts` takes and returns fractions (`0.05`). The conversion
into the simulation's fractions (`realReturn`, `stockShare`) happens there and
nowhere else: a component or `fire-simulation.ts` that divides by 100 itself is
how a unit bug gets in.

**Real dollars throughout.** Spending is restated in today's dollars with the CPI
ratio, and the simulation, the FI and Coast FI numbers and the chart are all
real. Nominal appears only as the return slider's input; `realReturn(levers)`
converts it using the inflation lever before it goes anywhere.

**Spending is the state, not the savings rate.** The yearly contribution is
`gross × (1 − tax) − spending + employer match` (0017, `annualContribution`);
gross leaves out interest and dividends, which the historical total returns
already reinvest. The savings-rate slider is a view of
spending (`spendingForSavingsRate`), so editing the tax rate moves the savings
rate and leaves what the user spends alone.

**The tax-rate gate.** `derivedTaxRatePct` is null unless the transactions support
it (no cash income — an RSU-only profile has none — under six months of history,
no income transactions in the window, or a result outside 0 to 60). Null renders
only the tax prompt, and the rate commits on submit, not per keystroke. A submitted
rate becomes part of `defaults`, so "Reset to defaults" keeps it rather than asking
again; at that rate the assumptions panel says "entered by you", and moved off it
says "adjusted by you (you entered X%)" with the slider marked modified. Pinned in
`FireCalculatorClient.test.tsx` and `e2e/fire.spec.ts`. A profile with no income
(`grossIncome <= 0`) skips the prompt: `defaultLevers` sets the tax rate to 0 and
its slider is disabled.

**Rental income ends with its property.** A rental stream can name a `property` account
(`propertyAccountId`). `isRentalStreamCounted` (`lib/fire-inputs.ts`) drops it from
gross income, cash income (so the derived tax rate doesn't compare the bank with rent
that stopped) and the projection's retired contribution once that account is
*archived*; an unlinked stream is perpetual, and hiding a property does not stop its
rent. The rule lives in `buildFireInputs` so FIRE and projections agree about the same
working year (decision 0019).

**Dates.** Month keys are `"YYYY-MM"` sliced from `"YYYY-MM-DD"` transaction
dates, never built from a `Date`; `asOf`'s month comes from its local fields
(decision 0010).

**Market data is generated, never hand-edited.** `lib/market-history-data.ts`
(annual real stock and bond returns since 1871, plus `MARKET_HISTORY_SOURCE`)
ships to the client. `lib/cpi-data.ts` (monthly CPI since 1970-01) is imported only
by the fire page so its rows stay out of the client bundle — a convention, not a
guard, so nothing else should import it. To refresh both: download
`ie_data.xls` from https://shillerdata.com/, `pip3 install --user pandas xlrd`
once, then `python3 -E scripts/build-market-history.py ~/Downloads/ie_data.xls`
(`-E`, not `-I`, which would hide the user site-packages) and commit the two
files. The script finds columns by label and exits non-zero on a missing or
ambiguous one rather than reading the wrong column. The data is Robert J.
Shiller's U.S. stock market data; the credit is in the README and in the
generated headers.

**Decisions:**
`0015-fire-recentred-historical-sequences.md` (replay real windows, recentred in
log space; complete windows only; accumulation only),
`0016-fire-spending-baseline.md` (full-history average in today's dollars, big
one-offs amortized), `0017-fire-savings-from-profile-income.md` (savings from
profile gross income and a tax rate pre-filled from the bank), all in
`docs/decisions/`.

### Architecture: Net worth projections (`lib/projection*.ts`, `components/Projection*.tsx`)

Roadmap #3; plan `docs/saffron-wealth-net-worth-projections-plan.md`. **Read-only:** no
API route, nothing derived is persisted. The two columns it added (the property
appreciation rate and the rental stream's property link) are edited on the Net Worth and
Financial Profile pages.

**Data flow.** `app/(app)/projections/page.tsx` is an async RSC like the FIRE page: the
current profile, active and archived accounts, the balance events and the **full**
transaction history. `buildProjectionInputs` (`lib/projection-inputs.ts`, pure) calls
`buildFireInputs` and adds what FIRE doesn't need — the properties with their
appreciation rates, the rental streams (counted or not), the non-investable balance, and
the actual net-worth series (the page computes the Net Worth chart's own with
`computeNetWorthSeries` and passes it in). It
returns `no-profile`, `no-spending` or `ready`. The client runs `runScenarios` in
`useMemo` on every lever change. `lib/cpi-data.ts` is imported by the page only, as on FIRE.

**Deterministic, 100 calendar years, real dollars** (decision 0018). Conservative / Base /
Optimistic are the real-return lever -2 / 0 / +2 points (`SCENARIO_SPREAD_PCT`); nothing
else differs between them. Working years use FIRE's contribution (`yearlyContribution`,
shared in `lib/fire-levers.ts`; FIRE's `annualContribution` wraps it) and mid-year step; from the retirement age the
yearly change is counted rent after tax minus spending. Year 0 equals the Net Worth card
(pinned in `lib/projection-inputs.test.ts`). Properties grow at the stored nominal rate
deflated by the profile's inflation (`realAppreciation`); a rate below inflation is a
negative real rate and is not clamped; no rate means flat. Loans are flat. The investable
portfolio is floored at 0 only in a year whose contribution is negative (spending went
unmet); the first such year is "runs out in YYYY (age N)". A negative balance with a
contribution of 0 or more (card debt above the liquid accounts) is carried as debt, not
floored.

**The percent/fraction boundary is `lib/projection-levers.ts`.** Levers, the stored
appreciation rate and everything displayed are percents; `lib/projection.ts` takes
fractions. As on FIRE, a component that divides by 100 itself is how a unit bug gets in.

**Same tax gate as FIRE.** `TaxRatePrompt` is the one component for both pages. A
submitted rate joins this page's `defaults` (so Reset keeps it) and is not shared with the
FIRE page.

**Chart.** `ProjectionChart` is hand-rolled SVG on `NetWorthChart`'s scale helpers, linear
axis (a log axis cannot show 0, where a run-out lands). Index k plots at the fractional
year of `asOf` plus k so actual history joins the projection at today; the year table
labels row k as `startYear + k`.

**Decisions:** `0018-net-worth-projections-deterministic-100-years.md`,
`0019-rental-income-ends-with-its-property.md`.

**A linked account that stops being a property.** The editor lists the link flagged "no
longer a property" and `buildFireInputs` still counts it (the account is active), but
`saveFinancialProfile` refuses a save that still carries it, as for an ineligible
contribution target; the user unlinks it first.

### Auth subsystem (`lib/auth/`)

This is the most production-grade part of the codebase. It exists partly as a
learning vehicle — the author wanted to actually understand session and
credential security rather than delegate it.

| File                                | What it does                                                                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `server.ts`                         | `getSession()` — reads the session cookie name (`__Host-sw_session` in prod, `sw_session` in dev) and calls `readSession()`.    |
| `sessions.ts`                       | Create/read/revoke/rotate sessions. Stores only `SHA-256(rawToken)` in DB. 30-day TTL. Debounces `lastSeenAt` updates to 60s.   |
| `session-cookie.ts`                 | `setSessionCookie` / `clearSessionCookie` with `HttpOnly`, `Secure` (prod), `SameSite=Strict`.                                  |
| `password.ts`, `password-rules.ts`  | Argon2id hash/verify; min 12 / max 128 chars; `getDummyHash()` for uniform-timing login failure.                                |
| `csrf.ts`, `csrf-shared.ts`, `csrf-client.ts` | Double-submit CSRF: non-HttpOnly `sw_csrf` cookie + `x-csrf-token` header (see `CSRF_HEADER_NAME`), constant-time compare.                        |
| `rate-limit.ts`                     | Sliding-window 5/min via Upstash; in-memory fallback for dev (UNSAFE across serverless instances — set Upstash in prod).        |
| `exponential-backoff.ts`            | Per-account backoff table `[0,1,2,4,8,16,32,60]` seconds keyed on `emailNormalized`. Uses a `pg_advisory_xact_lock` to close concurrent-bypass race. |
| `hibp.ts`                           | Pwned Passwords k-anonymity check — sends only first 5 chars of SHA-1, never the full hash or plaintext. Fails open with audit event. |
| `blocklist.ts`, `blocklist-data.ts` | Common-password blocklist (refreshable via `scripts/fetch-blocklist.mjs`).                                                       |
| `validation.ts`                     | Hand-rolled email / name / register-body / login-body validators.                                                                |
| `reset-tokens.ts`                   | Password-reset tokens — 15min TTL, SHA-256-hashed at rest, single-use (`consumedAt`).                                            |
| `email.ts`                          | Resend wrapper. With no API key configured, logs the message to console (handy for local dev).                                  |
| `google-oauth.ts`, `oauth-state.ts` | Manual Google OIDC flow (no Auth.js). State nonce in short-lived cookie, constant-time compare on callback.                      |
| `picture-storage.ts`                | Validates uploaded image bytes via `file-type` magic-byte sniff (NOT trusting `Content-Type`), re-encodes through `sharp` (drops EXIF, normalizes orientation, 512×512 WebP), uploads to Vercel Blob or local dir. 5MB cap. |
| `audit-log.ts`                      | `recordAuthEvent()` — never throws, never blocks the auth flow on its own failure.                                              |
| `request-info.ts`                   | Best-effort `clientIp()` + `userAgent()` from headers.                                                                          |

API routes mirror this: login uses a single Postgres transaction holding an
advisory lock so the rate-limit + verify + record-failure sequence can't be
raced (`app/api/auth/login/route.ts`). Always runs an Argon2 verify even on
unknown emails, to keep timing uniform.

Cron sweeps (`vercel.json`):
- `0 3 * * *` — `/api/cron/sweep-sessions` — expired sessions + consumed/expired reset tokens (>30 days).
- `0 4 * * 0` — `/api/cron/sweep-audit-events` — retention (default 365 days, override via `AUDIT_RETENTION_DAYS`, min 30).

Both gated by `Authorization: Bearer ${CRON_SECRET}`.

### Testing

Two test runners, three scopes:

- **Vitest unit tests** (`npm test`) — `happy-dom` env; excludes `e2e/**`.
  `vitest.setup.ts` runs `@next/env`'s `loadEnvConfig()` so tests see
  `.env`/`DATABASE_URL` the same way Next.js does.

  Three categories of unit tests:
  1. **`lib/auth/*.test.ts`** — one file per primitive (blocklist, csrf,
     exponential-backoff, google-oauth, hibp, oauth-state, password,
     picture-storage, reset-tokens, sessions). Pure-logic; no DB.
  2. **`lib/budget-utils.test.ts`**, **`proxy.test.ts`** — pure-logic tests
     for the budget engine and the Edge middleware. The proxy test uses a
     hand-rolled `NextRequest` shim.
  3. **API route integration tests** in `app/api/{profile,accounts,transactions,budgets,financial-profile}/__tests__/` —
     e.g. `route.test.ts`, `id.test.ts` (or feature-specific names like
     `picture.test.ts`, `change-password.test.ts`). These call the actual
     route handlers with a constructed `NextRequest` against a real local
     Postgres. `next/headers`' `cookies()` is mocked per file via
     `vi.hoisted(...)` + `vi.mock(...)`; each directory has its own
     `helpers.ts` with `seedUser()` / `seedSession()` / `makeRequest({csrfToken})`
     (and, for accounts/transactions/budgets, a `seedCategory()`/similar) —
     cloned per directory rather than shared, matching the "one test file per
     primitive" bar. Network-dependent paths (HIBP, Vercel Blob) are mocked
     per test. Ownership/cross-user isolation gets its own test in every one
     of these files (seed two users, assert user A can't touch user B's row).
  4. **Component unit tests** colocated as `components/*.test.tsx` — RTL +
     `@testing-library/jest-dom`. `components/__tests__/test-utils.tsx`
     exports `renderWithApp(ui, { categories?, transactions?, budgets? })`
     which wraps the UI in `AppProvider` with the optional seed props and
     `offline` (always on for tests — see "Architecture: financial-data
     hydration"). Components that only fetch their own data directly
     (`NetWorthClient`) don't need `renderWithApp` and have no colocated test
     — their mutation flow is covered by E2E instead.

- **Playwright E2E** (`npm run test:e2e`) — boots the Next dev server on port
  3100 (intentionally NOT 3000, so local dev never gets disturbed). Real
  Chromium. Real Postgres. `playwright.config.ts` calls `loadEnvConfig()`
  itself so fixtures see `DATABASE_URL`. `e2e/fixtures.ts` creates a
  worker-scoped `User` row + real `Session` row and pre-sets the `sw_session`
  cookie in the browser `context` fixture, so smoke tests get an
  authenticated session without going through the login form.

  Files: `e2e/smoke.spec.ts` (app shell, nav, alerts popover, transaction
  filters, budget editing, transaction persistence across a reload);
  `e2e/net-worth.spec.ts` (account add/edit/delete, a property's appreciation rate surviving a reload); `e2e/financial-profile.spec.ts`
  (save, reload, versioning, unchanged-save no-op, a rental stream's property link surviving a reload); `e2e/projections.spec.ts` (tax prompt, today's net worth and three scenario rows, a row for this year + 100 in the Table tab, the rental stream counted while its property is owned and "not counted" once archived, Reset to defaults); `e2e/fire.spec.ts` (tax
  prompt, FI number moving with the withdrawal-rate slider, Coast FI tab, reset
  keeping the entered tax rate — seeded with an RSU-only profile so the prompt is always shown, whatever today's
  date is relative to the fixed fixture dates); `e2e/auth-middleware.spec.ts`
  (gating — proxy redirect, forged shape-valid cookie rejected by the (app)
  layout); `e2e/theme.spec.ts` (OS default, explicit override, and the
  server-rendered `data-theme` after a reload).

  `e2e/visual.spec.ts` is different: full-page screenshots of every screen (projections in both views) in
  both themes, compared against **local, uncommitted** baselines (font
  rendering differs between macOS and CI Linux). It's skipped unless `VISUAL`
  is set. Use it as a gate for changes meant to be visually neutral: on the base
  branch run `npm run test:visual -- --update-snapshots`, then
  `npm run test:visual` on yours. It compares with `threshold: 0`, because
  Playwright's default per-pixel tolerance passed a grey-vs-navy field. `e2e/fixtures.ts`'s worker-scoped user is seeded with real Postgres
  rows built from `MOCK_CATEGORIES`/`MOCK_TRANSACTIONS`/`MOCK_BUDGETS` (Phase
  2a made financial data real, so `smoke.spec.ts`'s assertions — a Netflix
  transaction, a budgeted Groceries category with enough history for "Use
  this →" — need to actually exist in the DB now, not just in a mock array).

- **CI** (`.github/workflows/ci.yml`) — single job. Spins up a `postgres:16`
  service container, sets `DATABASE_URL`, runs `prisma migrate deploy` then
  `prisma migrate status` (drift check), then lint → build → unit tests →
  install Playwright → e2e. Uploads `playwright-report/` on failure.

- **`.githooks/pre-push`** — runs lint + typecheck + unit tests before every
  push. Activated automatically via the `prepare` script in `package.json`
  (`git config core.hooksPath .githooks`).

Coverage notes:
- Heavy on auth — every primitive has a test file.
- Budget logic has one big test file (`lib/budget-utils.test.ts`), including
  the `'transfer'`-category-exclusion cases added in Phase 2a.
- All `/api/{profile,accounts,transactions,budgets,financial-profile}/*` routes have integration
  tests against real Postgres.
- All Budget* and Transaction* components have unit tests, plus
  `SummaryCards`, `MonthNavigator`, `MonthlyReviewWidget`, `AccountRow`,
  `AccountEditModal`, `NetWorthSummaryCards`. Smoke E2E exercises the
  integrated flows (including a real page reload to prove persistence).
- Proxy is unit-tested in `proxy.test.ts` with a hand-rolled `NextRequest`
  shim and also E2E'd in `e2e/auth-middleware.spec.ts`.

Testing gotchas (learned the hard way — repeat at your peril):
- **`happy-dom` doesn't always fire form `submit` from a button click.**
  Use `fireEvent.submit(form)` directly. Since `TransactionForm`'s
  `handleSubmit` became `async` (Phase 2a — it awaits `addTransaction`), the
  `submitForm()` helper in `components/TransactionForm.test.tsx` wraps that
  `fireEvent.submit` in `await act(async () => {...})` and every call site
  awaits it, so the state update flushes before assertions run.
- **`vi.useFakeTimers()` deadlocks `user-event`** (which uses real
  `setTimeout` internally). When you need to pin `Date`, use
  `vi.useFakeTimers({ toFake: ["Date"] })` — see `MonthlyReviewWidget.test.tsx`.
- **`NextRequest` doesn't parse a `Cookie` header into `req.cookies`.** In
  tests, construct the request then call `req.cookies.set(name, value)`.
- **`content-length` is a forbidden Fetch header.** You can't fake an
  oversized upload without sending a real oversized body. The byte cap is
  redundantly enforced by `validateImageBuffer` in `lib/auth/picture-storage.ts`,
  which is unit-tested directly.

### Conventions & house style

- **Validation is hand-rolled.** No Zod. Match the style in
  `lib/auth/validation.ts` / `components/TransactionForm.tsx`.
- **No state library.** React Context + `useState` + `useMemo`. If you reach
  for one, surface that as a design conversation first.
- **Server Components by default**, `"use client"` only where needed
  (`app/providers.tsx`, interactive forms, `app/(app)/transactions/page.tsx`,
  `app/(app)/profile/page.tsx`, etc.).
- **Tailwind classes must appear as full strings.** Tailwind v3 purges classes
  that aren't present verbatim in source. `BudgetProgressBar` / `AlertBanner`
  store color classes in constant maps as full strings (e.g.
  `'bg-green-500'`), never assembled at runtime.
- **`data-state` attribute for components where styling IS the signal.**
  When color/style carries semantic meaning (over-budget, threshold hit,
  hidden), add a stable `data-*` attribute alongside the Tailwind classes
  and have tests assert against the attribute, not the class string. See
  `BudgetProgressBar` (`data-state="green|yellow|orange|red|deep-red|hidden"`),
  `BudgetCategoryRow` (`data-over-budget`, `data-hidden`, `data-category-type`),
  and `AlertBanner` (`data-threshold="80|100"`, plus `role="alert"`). Lets
  the UI reskin without invalidating tests.
- **`parseLocalDate` for `YYYY-MM-DD`.** `new Date("YYYY-MM-DD")` parses as
  UTC midnight and shifts the displayed day in negative timezones. The helper
  in `lib/budget-utils.ts` splits and constructs in local time. See the date
  conventions section below for which side of the boundary that belongs to.
- **Comments explain WHY, not WHAT.** See
  `lib/auth/exponential-backoff.ts:11-12`, `proxy.ts:3-12`,
  `lib/auth/picture-storage.ts:13-17` for the tone.
- **Errors never crash auth flows.** `recordAuthEvent` swallows internally.
  Audit-log failures must not block the user-visible response.
- **Token storage:** raw tokens go in cookies / email links; only SHA-256
  hashes go in the database (sessions, reset tokens). The CSRF cookie is the
  one exception — it's the cookie half of a double-submit pattern, so the
  plaintext is intentionally readable by client JS.
- **Colours go through theme tokens.** Write `text-fg-muted` / `bg-surface` /
  `bg-accent-solid`, never `text-gray-500` / `bg-white` / `bg-blue-600`.
  `tailwind.config.ts` *replaces* Tailwind's palette with the tokens in
  `lib/theme-tokens.ts`, so a raw shade produces no CSS, and
  `components/__tests__/no-raw-colors.test.ts` fails on one (that's the loud
  half, since an unknown class otherwise just renders unstyled). Need a colour
  that isn't there? Add a token with a value for **both** themes. Text and
  button-fill tokens are deliberately separate (`accent` vs `accent-solid`). The
  only raw hues left are the categorical palette, because `Category.color`
  stores Tailwind class names in Postgres. See
  `docs/decisions/0012-theme-tokens-and-cookie-preference.md`.
- **Theme preference is the `sw_theme` cookie** (`light`/`dark`/`system`),
  read in `app/layout.tsx` to set `<html data-theme>` before first paint. It's
  a display setting: not on `User`, not HttpOnly, no CSRF.
- **Two route groups: `(app)` and `(auth)`.** Both render under the same root
  layout, but `(app)` has an additional layout that runs `getSession()` and
  draws the Sidebar + TopHeader chrome.

### Decision records

`docs/decisions/` holds one short record per decision the code leans on, with
the context and the rejected alternative. Source comments state the current
invariant and link there rather than carrying the argument inline — which is
what the numbered "Ruling N" references used to do, from files that never
defined them.

Its index also maps the "Task N" references that appear in comments to the
plan sections they came from. If you find yourself writing a comment that
explains why something *isn't* done the obvious way, and the explanation is
longer than the code, it belongs in a record with a link from the code.

A decision that was later overturned keeps its record, marked **Superseded** —
see `0007-never-retype-an-existing-account.md`, which documents both the rule
and the one it replaced.

### Date conventions: where UTC ends and local begins

Two date conventions live in this codebase. Both are correct, and they are
**not** being unified — each has reasoning the other would break. A future
author reading one file will get the other wrong unless they know the boundary,
so here it is:

- **Persistence and query layers are UTC.** `lib/date-utils.ts`
  (`dateStringToUtcDate` / `utcDateToDateString`), used by `lib/transactions.ts`
  and `lib/accounts.ts`. The columns these feed — `Transaction.date`,
  `Account.balanceAsOf`, `AccountBalanceEvent.asOf` — are all `@db.Date` with no
  time component, and the value must land on the exact calendar day named.
  `new Date(y, m, d)` builds *local* midnight, which serializes to the previous
  calendar day in any negative-UTC-offset timezone.

- **Period and calendar math is local.** `parseLocalDate` and everything built
  on it in `lib/budget-utils.ts`. A budget month is whatever month the user is
  standing in; deriving period bounds in UTC would put someone in UTC-8 into
  next month's budget for the last 16 hours of every month.

- **`"YYYY-MM-DD"` strings are the interchange format across the boundary.**
  Every value crossing between the two layers is a string, never a `Date`. That
  is what keeps round-trips consistent despite the two conventions, and it is
  why this is a maintenance hazard rather than a live bug.

One place that looks like a violation and is not: `validateDate` in
`lib/transaction-validation.ts` constructs a local `Date` to check that a date
string is a real calendar day. It is a round-trip check, the `Date` never
escapes the function, and reading the fields back in the same calendar system is
what makes the comparison meaningful.

If you add a date, decide which side of the boundary it is on first. If it
touches the database, it is UTC.

### Gotchas & non-obvious decisions

- **`middleware.ts` is a one-liner that re-exports from `proxy.ts`.** The
  rename was deliberate (clearer name; "middleware" is reserved by Next).
- **`app/(app)/layout.tsx` fails closed.** Wrap the `getSession()` call in
  `try {} catch {}` and treat any throw as "no session." A DB outage should
  log users out, not leak protected pages.
- **`getSession` is wrapped in `React.cache`** — it's safe to call multiple
  times within the same RSC render; only one DB query fires.
- **`isPassthrough` in the proxy is doubled up with the matcher regex** on
  purpose — the matcher hasn't been reliable across all Next/Vercel versions.
- **The `(app)` layout sets `ml-14 sm:ml-56`** — that's the width of the
  fixed-position sidebar. Changing sidebar width requires updating both.
- **Mock data is tuned to show every bar color on first load** (PRD
  Implementation Log → Phase 1). Don't "normalize" the mock data to all-green
  without thinking about visual QA.
- **`CashflowCard` is fully implemented but not currently rendered on the
  main page.** It's available as a building block for the future Cashflow tab
  / Reports surface (PRD → Post-Phase Changes).
- **`getHistoricalAverage` averages over months that *had* spend**, not over
  all 12 months — mirrors how a user mentally estimates "what do I normally
  spend on this?" If you change this, update the PRD note that calls it out.
- **`prepare` script in `package.json`** installs the git hooks pointer
  automatically on `npm install`. New contributors get pre-push checks
  without any extra step.
- **`predev` runs `prisma generate`.** Pulling or switching to a branch that
  changes `schema.prisma` doesn't regenerate the client, and a stale one asks
  the migrated database for columns it no longer has (this happened with the
  Financial Profile's renamed age column). Restart the dev server after a
  schema change; a running one keeps the client it loaded.
- **`prisma/migrations/` is now the source of truth, and CI enforces it.**
  Author schema changes with `npm run db:migrate`, not `db:push`. `db:push`
  remains in `package.json` as an escape hatch, but reaching for it is what
  produced five tables of untracked drift; CI's `migrate status` step now
  fails the build if `schema.prisma` runs ahead of the migrations again.
  Generate a migration against a **scratch** database
  (`createdb saffron_migrate_check`), never the dev DB, then verify the
  round-trip with `migrate deploy` + `migrate status` on a freshly dropped
  copy before committing.
- **Before adding a Prisma model, check the live dev DB for tables that aren't
  in `schema.prisma`.** During the Net Worth Phase 1 build, the dev DB turned
  out to contain an uncommitted, abandoned financial-persistence experiment
  (`Account`/`Category`/`Budget`/`Transaction` tables using `amountCents` +
  `archivedAt` conventions) that predated any code referencing it. It was
  cleaned up (dropped, except the `archivedAt` soft-delete convention, which
  was intentionally adopted for the new `Account` model). If you hit an
  unexpected table again, treat it the same way: inspect before touching, and
  ask before dropping anything with real user data.
- **`Category.id` / `Transaction.id` are global primary keys, not scoped per
  user.** `e2e/fixtures.ts`'s worker-scoped seed learned this the hard way:
  reusing `MOCK_CATEGORIES`' fixed ids (`'housing'`, `'groceries'`, ...)
  verbatim across Playwright's parallel workers collided on the PK. The fix —
  let Prisma generate real ids per worker and build a `mock id → real id` map
  before inserting `MOCK_TRANSACTIONS`/`MOCK_BUDGETS`, which reference
  categories by the mock id. If a fixture setup throws before calling `use()`,
  Playwright never runs that fixture's teardown code (the cleanup after
  `use()`) — a worker user created during a failed seed is orphaned, not
  auto-removed. Check for `e2e-worker-*@example.test` / `manual-smoke-*` stray
  users in the dev DB after a failed E2E run.
- **`CategoryType` includes `'transfer'`**, not just `'expense'`/`'income'` —
  added for Monarch-imported transfer-between-accounts rows. Every sum in
  `lib/budget-utils.ts` filters by strict equality (`t.type === 'income'` /
  `'expense'`), so a `'transfer'` value is excluded automatically everywhere —
  no additional filtering was needed when this was added. There is no budget
  UI for transfer categories and none is planned; `buildBudgetProgressList`
  excludes them the same way it excludes any category with no `Budget` row.

### Environment variables

`.env.example` lives at the repo root — copy to `.env` and edit. The Postgres
URL is the only hard requirement for local dev; everything else degrades
gracefully:

| Var                                 | Required for                         | Without it                                |
|-------------------------------------|--------------------------------------|-------------------------------------------|
| `DATABASE_URL`                      | Auth (anything DB-backed)            | App won't boot the (app) routes.          |
| `APP_BASE_URL`                      | Absolute links in emails; OAuth callback base in prod | Derives the base from the request URL.  |
| `GOOGLE_OAUTH_CLIENT_ID`            | Google sign-in flow                  | Google button redirects to `?oauth=unconfigured`. |
| `GOOGLE_OAUTH_CLIENT_SECRET`        | Google sign-in flow                  | Same — and a half-configured pair is refused at `/start` with a logged reason. |
| `GOOGLE_OAUTH_REDIRECT_URI`         | Pinning the callback to the URI registered in the Google console | Callback URI is derived from `APP_BASE_URL` or the request origin. |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Password-reset emails              | Logs the email body to console instead.   |
| `UPSTASH_REDIS_REST_URL/TOKEN`      | Cross-instance rate limiting         | Falls back to per-process in-memory map.  |
| `BLOB_READ_WRITE_TOKEN`             | Avatar upload in production          | Writes to `public/uploads/avatars/`.      |
| `CRON_SECRET`                       | Vercel Cron endpoints                | Cron requests 401.                        |
| `AUDIT_RETENTION_DAYS`              | Override default 365-day retention   | Defaults to 365 (min 30).                 |

This table and `.env.example` must agree with what the code actually reads.
They did not for every Google variable at one point — the code read
`GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`/`NEXTAUTH_URL` while the docs named
`GOOGLE_OAUTH_CLIENT_ID`/`..._SECRET`/`GOOGLE_OAUTH_REDIRECT_URI`, so anyone
following the setup instructions got `/login?oauth=unconfigured`.
`npm run check:env` now diffs the two and the pre-push hook runs it.

### When you add a new feature

A few likely places that need a touch:

- **New nav surface?** Add it to the right section of `NAV_SECTIONS` in
  `lib/nav-config.ts`. The sidebar renders from this, with a divider between
  sections; no Sidebar.tsx edit needed.
- **New protected page?** Drop it inside `app/(app)/` — gating is automatic
  via the layout.
- **New unauthed page?** Drop it inside `app/(auth)/` and add the path to
  `AUTH_PATHS` in `proxy.ts` if you want the middleware to recognize it
  explicitly.
- **New API route that mutates server state?** Validate CSRF with
  `validateCsrfFromRequest(req)` at the top. Look at
  `app/api/profile/route.ts` or `app/api/auth/login/route.ts` for the pattern.
  For tests, copy the harness from `app/api/profile/__tests__/route.test.ts`:
  `vi.hoisted` + `vi.mock("next/headers")` for the session cookie, and
  `helpers.ts` for `seedUser`/`seedSession`/`makeRequest`.
- **New auth primitive?** Add a sibling file in `lib/auth/` and a matching
  `*.test.ts`. The bar in this directory is "one test file per module" — and it
  is now actually met, with two deliberate exceptions:
  `csrf-shared.ts` (two string constants) and `blocklist-data.ts` (a literal
  array of weak passwords, exercised through `blocklist.ts`'s own tests). Both
  are pure data, so a test would restate the file rather than pin behavior. Any
  module with a branch, a regex or a derived value gets a test, including small
  ones — `csrf-client.ts` is ten lines and has both.
- **New React component?** Colocate a `*.test.tsx` next to it. Use
  `renderWithApp` from `components/__tests__/test-utils.tsx` if the
  component reads `useApp()`; plain `render` from RTL otherwise. If color
  or styling encodes meaningful state, add a `data-state` (or similarly
  semantic `data-*`) attribute and assert on it.
- **Building the Monarch CSV import (Phase 2b)?** Categories/Transactions/
  Budgets are real Postgres now (Phase 2a) — `Category`/`Transaction`/`Budget`
  models, `lib/{categories,transactions,budgets}.ts` query layers,
  `lib/{transaction,budget}-validation.ts`. `Transaction.externalHash` (+
  `@@unique([userId, externalHash])`) already exists in the schema for
  import-dedup — Phase 2a's manual-entry path just never sets it (`null`),
  since Postgres treats distinct `NULL`s as non-equal so the constraint
  doesn't get in the way. The import still needs to *upsert* categories/
  accounts by name (not create blindly) and compute that hash per row. See
  `docs/saffron-wealth-net-worth-phase2-3-plan.md` for the full, decision-complete
  pipeline design (transform rules, transfer handling, dedup, account-type guessing).

### Quick reference

```
npm run dev                prisma generate, then start Next.js dev server (port 3000)
npm run build              prisma generate && next build
npm run start              Serve production build
npm run lint               ESLint
npm run typecheck          tsc --noEmit
npm test                   Vitest unit tests
npm run test:watch         Vitest in watch mode
npm run test:e2e           Playwright E2E (boots dev server on :3100)
npm run test:e2e:ui        Playwright in UI mode
npm run test:visual        Screenshot gate, both themes, vs local baselines (see Testing)
npm run db:generate        prisma generate
npm run db:deploy          prisma migrate deploy  (setup / CI / deploy path)
npm run db:status          prisma migrate status  (drift check)
npm run db:migrate         prisma migrate dev     (author a new migration)
npm run db:push            prisma db push  (escape hatch; bypasses migrations)
```
