// Financial-profile taxonomy and derivations (pure logic — no DB, no React).
// The string unions in lib/types.ts are enforced here in the app layer, the
// same way lib/account-utils.ts enforces AccountType.

import type {
  Account,
  AccountBucket,
  AccountType,
  ContributionAccountOption,
  FilingStatus,
  FinancialProfile,
  FinancialProfileInput,
  IncomeKind,
  IncomeStream,
  PayFrequency,
  PropertyAccountOption,
} from "./types";
import { getBucketForType } from "./account-utils";
import { roundToCent } from "./money";

export const INCOME_KINDS: IncomeKind[] = [
  "salary",
  "bonus",
  "rsu",
  "espp",
  "rental",
  "self_employment",
  "interest_dividends",
  "other",
];

export const INCOME_KIND_LABELS: Record<IncomeKind, string> = {
  salary: "Salary",
  bonus: "Bonus",
  rsu: "RSUs",
  espp: "ESPP",
  rental: "Rental income",
  self_employment: "Self-employment",
  interest_dividends: "Interest & dividends",
  other: "Other",
};

export const PAY_FREQUENCIES: PayFrequency[] = [
  "weekly",
  "biweekly",
  "semimonthly",
  "monthly",
  "quarterly",
  "semiannual",
  "annual",
  "irregular",
];

export const PAY_FREQUENCY_LABELS: Record<PayFrequency, string> = {
  weekly: "Weekly",
  biweekly: "Every two weeks",
  semimonthly: "Twice a month",
  monthly: "Monthly",
  quarterly: "Quarterly",
  semiannual: "Twice a year",
  annual: "Once a year",
  irregular: "Irregular",
};

// What a new stream of each kind is usually paid on, so adding one starts
// from a sensible frequency. A suggestion only — the user can change it.
export const DEFAULT_FREQUENCY_BY_KIND: Record<IncomeKind, PayFrequency | null> = {
  salary: "biweekly",
  bonus: "annual",
  rsu: "quarterly",
  espp: "semiannual",
  rental: "monthly",
  self_employment: "irregular",
  interest_dividends: "quarterly",
  other: null,
};

export const FILING_STATUSES: FilingStatus[] = [
  "single",
  "married_joint",
  "married_separate",
  "head_of_household",
  "qualifying_surviving_spouse",
];

export const FILING_STATUS_LABELS: Record<FilingStatus, string> = {
  single: "Single",
  married_joint: "Married filing jointly",
  married_separate: "Married filing separately",
  head_of_household: "Head of household",
  qualifying_surviving_spouse: "Qualifying surviving spouse",
};

export function isIncomeKind(value: unknown): value is IncomeKind {
  return typeof value === "string" && (INCOME_KINDS as string[]).includes(value);
}

export function isPayFrequency(value: unknown): value is PayFrequency {
  return typeof value === "string" && (PAY_FREQUENCIES as string[]).includes(value);
}

export function isFilingStatus(value: unknown): value is FilingStatus {
  return typeof value === "string" && (FILING_STATUSES as string[]).includes(value);
}

// Where a planned contribution can go. Debt is excluded because paying it
// down is loan tracking's question (roadmap #5), and a property's value isn't
// something you contribute to.
export const CONTRIBUTION_BUCKETS: AccountBucket[] = ["cash", "investments", "retirement"];

export function isContributionEligible(type: AccountType): boolean {
  return CONTRIBUTION_BUCKETS.includes(getBucketForType(type));
}

/**
 * The accounts the contribution editor shows: eligible active accounts, plus
 * every account the current version references — archived or re-typed since —
 * so each saved row renders as the account it holds. Dropping a referenced
 * account left its row showing "Choose an account" while it still held the
 * id, and the server then refused every save over it.
 */
export function contributionAccountOptions(
  active: Account[],
  archived: Account[],
  referenced: Set<string>,
): ContributionAccountOption[] {
  const option = (a: Account, isArchived: boolean): ContributionAccountOption => ({
    id: a.id,
    name: a.name,
    type: a.type,
    archived: isArchived,
    eligible: isContributionEligible(a.type),
  });
  return [
    ...active
      .filter((a) => isContributionEligible(a.type) || referenced.has(a.id))
      .map((a) => option(a, false)),
    ...archived.filter((a) => referenced.has(a.id)).map((a) => option(a, true)),
  ];
}

// What a rental stream can be tied to. Held to `property` rather than the whole
// real-estate bucket, because rent comes from a property you own and a
// mortgage is a debt, not a source of income.
export function isRentalPropertyEligible(type: AccountType): boolean {
  return type === "property";
}

/**
 * The properties the rental-income editor shows: active ones, plus every
 * account the current version links a stream to — archived or re-typed since —
 * so each saved row renders as the account it holds (the same reasoning as
 * contributionAccountOptions). An archived property nobody links to is a sold
 * house and isn't offered; one that is linked is how the stream reads
 * "(removed)".
 */
export function propertyAccountOptions(
  active: Account[],
  archived: Account[],
  referenced: Set<string>,
): PropertyAccountOption[] {
  const option = (a: Account, isArchived: boolean): PropertyAccountOption => ({
    id: a.id,
    name: a.name,
    archived: isArchived,
    eligible: isRentalPropertyEligible(a.type),
  });
  return [
    ...active
      .filter((a) => isRentalPropertyEligible(a.type) || referenced.has(a.id))
      .map((a) => option(a, false)),
    ...archived.filter((a) => referenced.has(a.id)).map((a) => option(a, true)),
  ];
}

// Milliseconds since the start of the instant's UTC month — comparable across
// years for the same month, which is what an anniversary check needs.
function sinceMonthStart(d: Date): number {
  return d.getTime() - Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

/**
 * The age a saved version implies at `on`: the anchored age plus the whole
 * years elapsed since its anchor. Lags the true age by under a year, never
 * leads it. See docs/decisions/0014-age-anchored-to-its-own-date.md.
 */
export function ageOn(
  profile: Pick<FinancialProfile, "anchoredAge" | "ageAnchoredAt">,
  on: Date,
): number {
  const saved = new Date(profile.ageAnchoredAt);
  const beforeAnniversary =
    on.getUTCMonth() < saved.getUTCMonth() ||
    (on.getUTCMonth() === saved.getUTCMonth() && sinceMonthStart(on) < sinceMonthStart(saved));
  const years = on.getUTCFullYear() - saved.getUTCFullYear() - (beforeAnniversary ? 1 : 0);
  return profile.anchoredAge + Math.max(0, years);
}

export function totalAnnualIncome(streams: Pick<IncomeStream, "annualAmount">[]): number {
  return roundToCent(streams.reduce((sum, s) => sum + s.annualAmount, 0));
}

// A saved version restated in the shape a save would send, with today's
// derived age — what the form pre-fills and what an incoming save is compared
// against.
export function toProfileInput(profile: FinancialProfile, on: Date): FinancialProfileInput {
  return {
    age: ageOn(profile, on),
    targetRetirementAge: profile.targetRetirementAge,
    expectedRealReturnPct: profile.expectedRealReturnPct,
    safeWithdrawalRatePct: profile.safeWithdrawalRatePct,
    inflationPct: profile.inflationPct,
    filingStatus: profile.filingStatus,
    employerMatch: profile.employerMatch,
    incomeStreams: profile.incomeStreams,
    contributionTargets: profile.contributionTargets,
  };
}

// Fixed key order, so two inputs built by different code paths serialize the
// same way when they mean the same thing.
function canonical(input: FinancialProfileInput): string {
  return JSON.stringify([
    input.age,
    input.targetRetirementAge,
    input.expectedRealReturnPct,
    input.safeWithdrawalRatePct,
    input.inflationPct,
    input.filingStatus,
    input.employerMatch && [input.employerMatch.matchPct, input.employerMatch.limitPct],
    input.incomeStreams.map((s) => [s.kind, s.label, s.annualAmount, s.frequency, s.propertyAccountId ?? null]),
    input.contributionTargets.map((c) => [c.accountId, c.annualAmount]),
  ]);
}

/**
 * Whether a save would change anything. Order-sensitive on both lists: the
 * order is what the user sees, so a reorder is an edit. See
 * docs/decisions/0013-financial-profile-append-only-versions.md.
 */
export function profileInputsEqual(a: FinancialProfileInput, b: FinancialProfileInput): boolean {
  return canonical(a) === canonical(b);
}
