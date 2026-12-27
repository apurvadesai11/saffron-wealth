# Saffron Wealth

A personal-wealth app built on the Boglehead and FIRE philosophy: track what you have, track what you spend, and close the gap between financial intention and real-time awareness. Set monthly budgets, track spending with color-coded progress bars, track net worth across accounts, and get contextual alerts before you overspend.

> **Status:** v0.6 — Monthly Budget, Net Worth (Phases 1–3), the Financial Profile, the FIRE calculator and net worth projections shipped on a production-grade auth foundation. All first-class financial data is persisted to Postgres. The remaining planning feature that runs on the profile (retirement planning) is next — see [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Features

### Net Worth (shipped)
- **Total Assets / Total Liabilities / Net Worth** computed only from accounts, never from transactions
- **12 account types across 5 buckets** — Cash; Investments (Brokerage, RSU, ESPP, HSA); Retirement (Traditional IRA, Roth IRA, 401(k), Roth 401(k)); Real Estate (Property); Debt (Credit Card, Loan/Mortgage)
- **Appreciation rate on properties** — an optional nominal %/yr on each `property` account; the projections page grows the property at it
- **Add / edit / delete accounts**, including changing an account's type across the asset↔liability line (which re-signs its existing balance history)
- **Net-worth-over-time chart** — hand-rolled SVG, range selector for 3M / 6M / YTD / 1Y / 3Y / 5Y / 10Y / MAX
- **Append-only balance history** — `AccountBalanceEvent` distinguishes `asOf` (the balance's own date) from `recordedAt` (write time), so backfilled history and live edits coexist
- **Archived accounts** in a collapsed group, excluded from totals, with a Restore action (soft delete via `archivedAt`)
- **Monarch balance-history import** — one global CSV backfills every account's history, with a preview, in-file and cross-file dedup, and a "Type disagreements" block that surfaces stored-type-vs-imported-sign conflicts for the user to resolve rather than silently re-typing accounts

### Financial Profile (shipped)
- **Declared planning inputs** on their own page — the numbers projections, the FIRE calculator and retirement planning will run on, instead of each inventing its own form
- **Income as typed streams** — salary, bonus, RSUs, ESPP, rental, self-employment, interest & dividends, other — each with a gross annual amount and how it's paid. A rental stream can name the property it comes from; its rent counts until that property is archived
- **Current age and target retirement age** — the age is stored as an anchor and advances on its own each year; editing anything else never resets it
- **Assumptions** — expected real return, safe withdrawal rate, inflation; deliberately no pre-filled defaults
- **Optional** — filing status, employer match (% of contributions up to % of salary), and annual contribution targets per cash, investment or retirement account
- **Append-only versions** — every save that changes something is kept as a dated version, so a number computed from last year's assumptions stays explicable; an unchanged save writes nothing

### FIRE Calculator (shipped)
- **Years to financial independence, as a spread rather than a point estimate** — your plan is replayed against every complete rolling stretch of US stock and bond history since 1871 (annual real returns, recentred to the return you declared), reported as five scenarios from best to worst with a percentile-band chart
- **FI number and Coast FI** — annual spending ÷ safe withdrawal rate, and the portfolio you'd need today to reach it by your target age without saving another dollar
- **Pre-filled from what the app already knows** — investable portfolio from your accounts (cash, investments and retirement, less credit-card debt; not your home), spending from your *full* transaction history restated in today's dollars with big one-off purchases spread over their useful life, income from the Financial Profile. The tax rate is estimated from your deposits when the history supports it and asked for otherwise
- **Every assumption on the page, and sliders for the levers** — savings rate, tax rate, nominal return, inflation, withdrawal rate and stock/bond allocation, with Reset to defaults. Read-only: nothing is saved, and all figures are in today's dollars
- **Data credit** — historical returns and CPI are from Robert J. Shiller's U.S. stock market data ([shillerdata.com](https://shillerdata.com/)), embedded at build time by `scripts/build-market-history.py`; the spreadsheet itself is not in the repo

### Net Worth Projections (shipped)
- **100 calendar years from this year, in three scenarios** — Conservative, Base and Optimistic at your declared real return minus 2, plus 0 and plus 2 points. Deterministic compounding rather than historical replay: 100-year windows overlap too heavily for percentile bands to mean anything
- **Chart and table** — your actual net worth history leads into the projection, and a Table tab gives one row per year with your age beside it. A scenario summary sits below both
- **Your whole balance sheet** — each property grows at its own appreciation rate (less inflation), loans are held at today's balance, and rental income counts until its property is archived. Earned income stops at your retirement age; after that your spending is drawn down, less rent, and the page says whether and when the portfolio runs out
- **Levers, not saved** — real return, annual spending, tax rate and retirement age, with Reset to defaults. All figures are in today's dollars

### Monthly Budget (shipped)
- **Pre-commitment budgeting** — Set monthly budget targets for income and expense categories
- **Auto-Set All** — Populate budgets from 12-month historical spending averages in one click
- **Color-coded progress bars** — Green/yellow/red/deep-red for expenses; inverse model for income tracking
- **Threshold alerts** — In-app notifications at 80% and 100% of expense budgets with remaining dollars and days; alerts auto-reset when a budget increase pushes spend back below the threshold
- **Monthly Review widget** — Budget / Cashflow tabs with a shared month navigator and Earned / Spent / Net summary cards pinned above the tab content
- **Month navigation** — Review budget performance for any past or future month

### Cashflow (shipped)
- **Budgeted income, budgeted expenses, and projected net** for the current month
- **Per-category spend-rate extrapolation** to month-end, with a sub-label that distinguishes a live projection from the plan alone

### Transactions (shipped)
- **Add and delete transactions**, filter by type, category, date range, amount range, and free-text search
- **Server-side paging and filtering** over a bounded hydration window, so the list scales past the import volume
- **Monarch transaction CSV import** — parses the real 11-column export, upserts accounts and categories by name, and dedups on Monarch's stable `Id` via `Transaction.externalHash`. Transfer-like rows (transfers, balance adjustments, credit-card payments) are routed by category name rather than amount sign, so moving your own money never lands in income or expense

### Accounts & auth (shipped)
- Email/password registration and sign-in (Argon2id hashing, HIBP k-anonymity check, common-password blocklist)
- Google OAuth sign-in (manual OIDC flow, no Auth.js)
- Password reset via email (Resend) with 15-minute single-use tokens
- Profile management — name, email, password, profile picture (Vercel Blob in prod; EXIF stripped, re-encoded to WebP)
- Session management — sign out of one device or all devices
- Per-account exponential backoff on failed logins (Postgres advisory locked), IP rate limiting (Upstash sliding window with in-memory fallback)
- CSRF double-submit, secure cookie defaults, full audit log

### Not yet built

Tracking is in good shape, and the FIRE calculator gives planning its first decades-long answer: when your current plan reaches financial independence. The projections page carries net worth 100 years forward with a simple drawdown. What it can't do yet is plan the drawdown itself. Notably absent: investment holdings (accounts carry a balance only — no positions, cost basis, or asset allocation, so the calculator takes one stock/bond split for the whole portfolio), loan amortization and payoff dates (loans are held flat in the projection), and retirement planning: Social Security, tax on withdrawals and withdrawal sequencing. Sequencing and rationale live in [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 15 (App Router, Server Components by default) |
| Language | TypeScript (strict mode) |
| UI | React 19, Tailwind CSS 3 |
| Database | PostgreSQL 16 via Prisma 5 |
| Charts | Hand-rolled inline SVG (no charting library) |
| CSV parsing | `papaparse` (a deliberate exception to the no-dependency house style — real Monarch exports contain quoted fields with embedded commas) |
| Password hashing | Argon2id (`@node-rs/argon2`) |
| Email | Resend (no-ops to console when unconfigured) |
| Rate limiting | Upstash Redis (in-memory fallback for dev) |
| File storage | Vercel Blob (prod) / `public/uploads/` (dev) |
| Image processing | `sharp` + `file-type` magic-byte sniff |
| Unit tests | Vitest + happy-dom + Testing Library |
| E2E tests | Playwright (Chromium) |
| CI | GitHub Actions |
| Deployment | Vercel (with cron jobs for session/audit-log sweeps) |

### Persistence model

Every first-class domain is persisted in Postgres: users, sessions, OAuth accounts, profile data, password-reset tokens, failed logins, audit events, **accounts, account balance history, categories, transactions, budgets, and financial-profile versions**. Two nullable columns carry what the projections need: `Account.appreciationRatePct` (set on a property) and `FinancialProfileIncome.propertyAccountId` (the property a rental stream comes from, cleared if that account is deleted). The projection's levers and scenarios are computed live and not stored.

The one exception is **alert dismissals**, which live in React state in `AppProvider` and reset on reload — deliberately, since the cost of losing one is that a dismissed alert re-shows.

`lib/mock-data.ts` still exists but is **test-fixture data only** now, used by `renderWithApp` and the E2E fixture. Production never falls back to it: the `(app)` layout always passes real (possibly empty) arrays.

Money is stored as `Decimal(14,2)` in Postgres and converted to a JS `number` at the query-layer boundary, since `Prisma.Decimal` otherwise serializes to a JSON string and would silently break `.toFixed()` call sites downstream.

## Project Structure

```
app/
  layout.tsx                 Root layout (fonts, metadata, global styles, data-theme from the sw_theme cookie)
  error.tsx                  Error boundary
  globals.css                Tailwind layers, body and form-field base styles
  (app)/                     Auth-gated route group
    layout.tsx               DB-backed session gate, AppProvider, sidebar/header chrome
    monthly-review/page.tsx  Monthly Review (summary cards + tabbed budget/cashflow)
    transactions/page.tsx    Transactions list + filters + add form + CSV import
    net-worth/page.tsx       Net worth chart, summary, accounts by bucket (the landing page; / redirects here)
    financial-profile/page.tsx  Declared planning inputs (income, ages, assumptions, savings)
    projections/page.tsx     Net worth projections (reads accounts, history and the full transaction history server-side; client runs the scenarios)
    fire/page.tsx            FIRE calculator (reads the full history server-side; client runs the replay)
    profile/page.tsx         Account, password, picture, sessions
  (auth)/                    Unauthenticated route group
    login, register, password-reset, password-reset/[token]
  api/
    accounts/                list/create, [id] patch/archive, balance-history import
    transactions/            list/create, [id] delete, import
    budgets/                 read/upsert budgets
    financial-profile/       PUT — save the profile as a new version
    auth/                    login, register, logout, logout-all, me, oauth/google/*, password-reset/*
    profile/                 read/update profile, change password, upload picture
    cron/                    sweep-sessions (daily), sweep-audit-events (weekly)
components/
  Sidebar, SidebarNavItem, TopHeader, SummaryCards, MonthlyReviewWidget, MonthNavigator
  BudgetCategoryList, BudgetCategoryRow, BudgetProgressBar, BudgetEditModal
  CashflowCard, AlertBanner, AlertPanel, AlertsButton
  TransactionForm, TransactionList, TransactionFilters, MonarchImportModal
  NetWorthClient, NetWorthChart, NetWorthSummaryCards, AccountBucketGroup,
  AccountRow, AccountEditModal, ArchivedAccountsGroup, BalanceHistoryImportModal
  FinancialProfileClient, IncomeStreamsEditor, ContributionTargetsEditor
  FireCalculatorClient, FireChart, FireLeverSlider, FireAssumptions, FireScenarioTable, TaxRatePrompt
  ProjectionsClient, ProjectionChart, ProjectionYearTable, ProjectionScenarioTable, ProjectionAssumptions
  __tests__/                 renderWithApp helper + contrast assertions
  auth/                      AuthCard, GoogleSignInButton, PasswordStrengthHint,
                             ProfilePictureUploader, AvatarFallback, AuthFormError
lib/
  api/                       Shared route plumbing: withApiHandler, the error
                             envelope, the CSV import handler
  types.ts                   Domain types (Category, Transaction, Budget, Account, alerts, projections)
  budget-utils.ts            Pure business logic (period bounds, spend calc, alerts, projections)
  account-utils.ts           Account taxonomy (type→bucket), net-worth math, balance formatting
  net-worth-history.ts       Balance events → net-worth-over-time series
  accounts.ts                Account query layer (Decimal→number at the boundary)
  categories.ts              Category query layer
  transactions.ts            Transaction query layer (server-side filter + page)
  budgets.ts                 Budget query layer
  financial-profile.ts       Financial profile query layer (append-only versions)
  financial-profile-utils.ts Profile taxonomy, age derivation, version equality
  fire-inputs.ts             Profile + accounts + history → the FIRE page's inputs
  fire-spending.ts           Spending baseline: CPI restatement, recurrence test, amortized one-offs
  fire-levers.ts             Slider state, FI / Coast FI numbers (the percent→fraction boundary)
  fire-simulation.ts         Historical-window replay, scenarios and chart bands
  projection.ts              One scenario's year-by-year path and run-out detection
  projection-levers.ts       Projection levers, scenario returns, real appreciation (the percent→fraction boundary)
  projection-inputs.ts       Profile + accounts + history → the projections page's inputs
  market-history-data.ts     Generated: annual real stock/bond returns since 1871 (Shiller)
  cpi-data.ts                Generated: monthly CPI since 1970 (server only)
  csv.ts                     papaparse wrapper + header validation
  monarch-transform.ts       Pure row→domain transforms shared by both imports
  transaction-import.ts      Phase 2b import pipeline
  balance-history-import.ts  Phase 3 import pipeline
  *-validation.ts            Hand-rolled validation (account, budget, transaction, financial profile)
  app-context.tsx            React Context provider (hydrated from Postgres)
  mock-data.ts               Test fixtures only — not a production fallback
  use-alert-state.ts         Derived-state hook for the alert bell + widget
  nav-config.ts              Sidebar nav registry
  date-utils.ts              UTC-safe "YYYY-MM-DD" <-> Date (persistence layer)
  money.ts                   The one round-to-cent helper
  use-focus-trap.ts          Tab containment + focus restore for modals
  security-headers.ts        CSP and the rest of the response header set
  db-errors.ts               Prisma error → user-facing message mapping
  prisma.ts                  PrismaClient singleton
  auth/                      sessions, csrf, password, password-rules, rate-limit,
                             exponential-backoff, hibp, blocklist, google-oauth,
                             oauth-state, reset-tokens, email-change-tokens,
                             picture-storage, request-info, safe-next, validation,
                             audit-log, email, server, session-cookie
prisma/
  schema.prisma              User, Session, OAuthAccount, PasswordResetToken,
                             FailedLogin, AuthEvent, Account, AccountBalanceEvent,
                             Category, Transaction, Budget, FinancialProfile
                             (+ FinancialProfileIncome, FinancialProfileContribution)
  migrations/                Versioned SQL migrations — the full schema. `migrate
                             deploy` on an empty database produces a working app
proxy.ts                     Next.js Edge middleware (cookie shape check + CSRF cookie)
middleware.ts                Re-exports from proxy.ts
e2e/                         Playwright tests + worker-scoped auth fixture
  smoke, net-worth, net-worth-history, monarch-import, financial-profile, fire, projections, auth-middleware,
  security-headers, accessibility
docs/
  decisions/                                    Decision records (one per ruling)
  ROADMAP.md                                    Now / Next / Later roadmap
  audit-remediation-plan.md                     Full-repo audit + remediation plan
  saffron-wealth-monthly-budget-prd.md          Monthly Budget PRD + implementation log
  saffron-wealth-net-worth-phase1-plan.md       Net Worth Phase 1 plan
  saffron-wealth-net-worth-phase2-3-plan.md     Net Worth Phases 2b & 3 plan
  saffron-wealth-financial-profile-plan.md      Financial Profile plan (roadmap #1)
  saffron-wealth-fire-calculator-plan.md        FIRE calculator plan (roadmap #4)
  saffron-wealth-net-worth-projections-plan.md  Net worth projections plan (roadmap #3)
scripts/
  fetch-blocklist.mjs        Refreshes lib/auth/blocklist-data.ts
  build-market-history.py    Shiller spreadsheet → lib/market-history-data.ts + lib/cpi-data.ts
  check-env-parity.mjs       Fails CI when code and .env.example disagree
CLAUDE.md                    In-depth project context for AI coding agents
```

## Getting Started

### 1. Postgres

All application data is backed by Postgres via Prisma. Start a local instance and create a database:

```bash
brew services start postgresql@16
createdb saffron_dev
```

(Any Postgres 14+ works — adjust the URL accordingly. Docker users can run `docker run -d --name saffron-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:16` and use `postgresql://postgres:postgres@localhost:5432/postgres`.)

### 2. Env

```bash
cp .env.example .env
```

Edit `.env` as needed. At minimum `DATABASE_URL` must point at a reachable Postgres. The OAuth, Resend, Upstash, and Blob keys are optional for local development — features that need them no-op or error individually (e.g. password-reset emails print to the console instead of sending when `RESEND_API_KEY` is unset).

### 3. Install + apply migrations + run

```bash
npm install                # also installs the pre-push git hook
npm run db:deploy          # applies prisma/migrations — creates every table
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

You'll be redirected to `/login` — create an account at `/register`, then the (app) routes unlock.

### 4. Load your data (optional)

Both imports live behind buttons in the UI and accept Monarch Money CSV exports:

- **Transactions** — Transactions page → import. Upserts accounts and categories by name.
- **Balance history** — Net Worth page → import. One global file (`Date, Balance, Account`) that backfills the chart.

Each import shows a preview before it writes, and both are safe to re-run: transactions dedup on Monarch's stable `Id`, and balance events dedup per account-and-date.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server on :3000 (runs `prisma generate` first) |
| `npm run build` | Production build (runs `prisma generate`) |
| `npm run start` | Serve production build |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run check:env` | Verify the env vars the source reads match `.env.example` |
| `npm test` | Run Vitest unit tests |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:e2e` | Run Playwright E2E tests (boots its own dev server on :3100; needs Postgres) |
| `npm run test:e2e:ui` | Playwright in UI mode |
| `npm run db:generate` | `prisma generate` |
| `npm run db:deploy` | Apply pending migrations (setup, CI, and deploy path) |
| `npm run db:migrate` | Author a new migration after editing `schema.prisma` |
| `npm run db:status` | Report whether `schema.prisma` has drifted from the migrations |
| `npm run db:push` | Force the schema on without a migration — **escape hatch only**; it is how five tables of drift went unnoticed |

A pre-push git hook runs `lint`, `typecheck`, and `test` before every push (installed automatically by `npm install`).

## Testing & CI

- **Unit tests** — Vitest. The bar is one test file per module in `lib/` and one colocated `*.test.tsx` per component. Where color or styling encodes meaningful state, components expose a semantic `data-*` attribute and tests assert on that rather than on Tailwind class strings, so the UI can be reskinned without invalidating tests.
- **E2E** — Playwright spins up its own dev server on port 3100 (so it never collides with local dev on :3000) and uses a worker-scoped fixture that creates a real `User` + `Session` row and pre-sets the session cookie.
- **CI** — GitHub Actions runs lint → build → unit → e2e against a `postgres:16` service container on every push to `main` and every PR. CI applies the schema with `prisma migrate deploy` and then runs `prisma migrate status`, so a model added to `schema.prisma` without a migration fails the build instead of surfacing at deploy time.

## Further reading

- [`docs/ROADMAP.md`](docs/ROADMAP.md) — What's shipped, what's next, and why in that order
- `docs/saffron-wealth-monthly-budget-prd.md` — Monthly Budget PRD and chronological implementation log
- `docs/saffron-wealth-net-worth-phase1-plan.md` — Net Worth Phase 1 (accounts + current net worth)
- `docs/saffron-wealth-net-worth-phase2-3-plan.md` — Net Worth Phases 2b & 3 (Monarch imports + over-time chart)
- `docs/saffron-wealth-financial-profile-plan.md` — Financial Profile (declared planning inputs, append-only versions)
- `docs/saffron-wealth-fire-calculator-plan.md` — FIRE calculator (historical-sequence replay, spending baseline, levers)
- `docs/saffron-wealth-net-worth-projections-plan.md` — Net worth projections (100-year scenarios, property appreciation, rent linked to its property)
- `CLAUDE.md` — In-depth architecture, auth subsystem, and conventions for AI coding agents
