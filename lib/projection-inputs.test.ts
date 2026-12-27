import { describe, it, expect } from "vitest";
import { computeNetWorth } from "./account-utils";
import { buildProjectionInputs } from "./projection-inputs";
import type { NetWorthPoint } from "./net-worth-history";
import type {
  Account,
  AccountType,
  FinancialProfile,
  IncomeStream,
  MonthlyCpi,
  Transaction,
} from "./types";

// Synthetic fixtures only (public repo): invented accounts and round amounts.

let nextAccountId = 0;
function account(type: AccountType, balance: number, overrides: Partial<Account> = {}): Account {
  nextAccountId += 1;
  return {
    id: `a${nextAccountId}`,
    name: `Account ${nextAccountId}`,
    type,
    institution: null,
    balance,
    balanceAsOf: "2026-10-01T00:00:00.000Z",
    hiddenFromNetWorth: false,
    appreciationRatePct: null,
    createdAt: "2024-01-01T00:00:00.000Z",
    updatedAt: "2026-10-01T00:00:00.000Z",
    ...overrides,
  };
}

function stream(kind: IncomeStream["kind"], annualAmount: number, overrides: Partial<IncomeStream> = {}): IncomeStream {
  return { kind, label: null, annualAmount, frequency: null, propertyAccountId: null, ...overrides };
}

function profile(overrides: Partial<FinancialProfile> = {}): FinancialProfile {
  return {
    version: 1,
    effectiveAt: "2026-01-01T00:00:00.000Z",
    anchoredAge: 40,
    ageAnchoredAt: "2024-03-01T00:00:00.000Z",
    targetRetirementAge: 55,
    expectedRealReturnPct: 5,
    safeWithdrawalRatePct: 4,
    inflationPct: 2.5,
    filingStatus: null,
    employerMatch: null,
    incomeStreams: [stream("salary", 150_000)],
    contributionTargets: [],
    ...overrides,
  };
}

/** One expense on the 15th of each month from 2025-01 to 2026-10. */
function rentPayments(): Transaction[] {
  const out: Transaction[] = [];
  for (let i = 0; i < 22; i += 1) {
    const month = 1 + (i % 12);
    const year = 2025 + Math.floor(i / 12);
    out.push({
      id: `t${i}`,
      description: "Rent",
      amount: 2_000,
      categoryId: "housing",
      type: "expense",
      date: `${year}-${String(month).padStart(2, "0")}-15`,
      merchant: "Landlord",
    });
  }
  return out;
}

const cpi: MonthlyCpi[] = [];
for (let i = 0; i < 34; i += 1) {
  const month = 1 + (i % 12);
  const year = 2024 + Math.floor(i / 12);
  cpi.push({ month: `${year}-${String(month).padStart(2, "0")}`, cpi: 100 });
}

const actualSeries: NetWorthPoint[] = [{ date: "2026-10-01", value: 123 }];

// Local calendar fields, because period math is local (decision 0010).
const OCT_15_2026 = new Date(2026, 9, 15);

function args(overrides: Partial<Parameters<typeof buildProjectionInputs>[0]> = {}) {
  return {
    profile: profile(),
    accounts: [] as Account[],
    archivedAccounts: [] as Account[],
    transactions: rentPayments(),
    asOf: OCT_15_2026,
    cpi,
    actualSeries,
    ...overrides,
  };
}

function ready(result: ReturnType<typeof buildProjectionInputs>) {
  if (result.state !== "ready") throw new Error(`expected ready, got ${result.state}`);
  return result.inputs;
}

describe("buildProjectionInputs", () => {
  it("splits net worth into investable, properties and the rest", () => {
    const home = account("property", 500_000, { name: "Rental duplex", appreciationRatePct: 3 });
    const inputs = ready(
      buildProjectionInputs(
        args({
          accounts: [
            account("brokerage", 250_000),
            account("credit_card", 2_000),
            home,
            account("loan_mortgage", 300_000),
          ],
        }),
      ),
    );
    expect(inputs.fire.portfolio.total).toBe(248_000);
    expect(inputs.properties).toEqual([
      { id: home.id, name: "Rental duplex", value: 500_000, appreciationRatePct: 3 },
    ]);
    expect(inputs.otherNonInvestable).toBe(-300_000);
    expect(inputs.actualSeries).toBe(actualSeries);
  });

  it("year 0 equals the Net Worth card", () => {
    const accounts = [
      account("cash", 10_000),
      account("brokerage", 250_000),
      account("401k", 80_000.55),
      account("credit_card", 2_000),
      account("property", 500_000, { appreciationRatePct: 3 }),
      account("property", 200_000, { hiddenFromNetWorth: true }),
      account("loan_mortgage", 300_000),
      account("uncategorized", 5_000),
      account("brokerage", 40_000, { hiddenFromNetWorth: true }),
    ];
    const inputs = ready(buildProjectionInputs(args({ accounts })));
    const propertyTotal = inputs.properties.reduce((sum, p) => sum + p.value, 0);
    // The hidden property is not listed, and the uncategorized account falls
    // into "other", so the card's number is reproduced either way.
    expect(inputs.properties).toHaveLength(1);
    const year0 = inputs.fire.portfolio.total + propertyTotal + inputs.otherNonInvestable;
    expect(year0).toBeCloseTo(computeNetWorth(accounts).netWorth, 2);
  });

  it("rental income counts linked-active and unlinked streams only", () => {
    const active = account("property", 400_000, { name: "Rental duplex" });
    const sold = account("property", 300_000, { name: "Old rental" });
    const result = ready(
      buildProjectionInputs(
        args({
          profile: profile({
            incomeStreams: [
              stream("salary", 150_000),
              stream("rental", 12_000, { label: "Duplex rent", propertyAccountId: active.id }),
              stream("rental", 9_000, { label: "Old rent", propertyAccountId: sold.id }),
              stream("rental", 3_000, { label: "Room rent" }),
            ],
          }),
          accounts: [active],
          archivedAccounts: [sold],
        }),
      ),
    );
    expect(result.rentalIncome).toBe(15_000);
    expect(result.rentalStreams).toEqual([
      { label: "Duplex rent", annualAmount: 12_000, propertyName: "Rental duplex", counted: true },
      { label: "Old rent", annualAmount: 9_000, propertyName: "Old rental", counted: false },
      { label: "Room rent", annualAmount: 3_000, propertyName: null, counted: true },
    ]);
  });

  it("leaves the property name empty when the linked id matches no account", () => {
    const result = ready(
      buildProjectionInputs(
        args({ profile: profile({ incomeStreams: [stream("rental", 6_000, { propertyAccountId: "gone" })] }) }),
      ),
    );
    expect(result.rentalStreams[0]).toMatchObject({ propertyName: null, counted: true });
  });

  it("passes the empty states through", () => {
    expect(buildProjectionInputs(args({ profile: null }))).toEqual({ state: "no-profile" });
    expect(buildProjectionInputs(args({ transactions: [] }))).toEqual({ state: "no-spending" });
  });

  it("startYear comes from local calendar fields", () => {
    // 00:30 local on 1 January 2027: west of UTC the UTC instant is later, so
    // toISOString() still says 2027; east of UTC it is earlier, so it says
    // 2026. 23:30 local on 31 December 2026 is the mirror: west of UTC the UTC
    // instant crosses into 2027, east of UTC it stays in 2026. Either way the
    // local year is what the user is standing in.
    const inputs = ready(buildProjectionInputs(args({ asOf: new Date(2027, 0, 1, 0, 30) })));
    expect(inputs.startYear).toBe(2027);
    const earlier = ready(buildProjectionInputs(args({ asOf: new Date(2026, 11, 31, 23, 30) })));
    expect(earlier.startYear).toBe(2026);
  });
});
