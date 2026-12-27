import { describe, it, expect } from "vitest";
import {
  ACCOUNT_TYPE_TO_BUCKET,
  ACCOUNT_TYPES_BY_BUCKET,
  BUCKET_ORDER,
  ACCOUNT_BUCKET_LABELS,
  ACCOUNT_TYPE_LABELS,
  isValidAccountType,
  getBucketForType,
  isLiability,
  computeNetWorth,
  groupAccountsByBucket,
  moveAccount,
} from "./account-utils";
import type { Account, AccountType } from "./types";

const ALL_TYPES: AccountType[] = [
  "cash",
  "brokerage", "rsu", "espp", "hsa",
  "traditional_ira", "roth_ira", "401k", "roth_401k",
  "property",
  "credit_card", "loan_mortgage",
  "uncategorized",
];

// Minimal Account fixture — only the fields the pure helpers read matter.
function acct(type: AccountType, balance: number, over: Partial<Account> = {}): Account {
  return {
    id: `${type}-${balance}`,
    name: type,
    type,
    institution: null,
    balance,
    balanceAsOf: "2026-07-17T00:00:00.000Z",
    hiddenFromNetWorth: false,
    appreciationRatePct: null,
    createdAt: "2026-07-17T00:00:00.000Z",
    updatedAt: "2026-07-17T00:00:00.000Z",
    ...over,
  };
}

describe("taxonomy maps", () => {
  it("maps every AccountType to a bucket", () => {
    for (const t of ALL_TYPES) {
      expect(ACCOUNT_TYPE_TO_BUCKET[t]).toBeDefined();
    }
    expect(Object.keys(ACCOUNT_TYPE_TO_BUCKET).sort()).toEqual([...ALL_TYPES].sort());
  });

  it("ACCOUNT_TYPES_BY_BUCKET covers every type exactly once and agrees with the type→bucket map", () => {
    const flattened = BUCKET_ORDER.flatMap((b) => ACCOUNT_TYPES_BY_BUCKET[b]);
    expect(flattened.sort()).toEqual([...ALL_TYPES].sort());
    for (const b of BUCKET_ORDER) {
      for (const t of ACCOUNT_TYPES_BY_BUCKET[b]) {
        expect(ACCOUNT_TYPE_TO_BUCKET[t]).toBe(b);
      }
    }
  });

  it("BUCKET_ORDER contains every bucket in display order, uncategorized last", () => {
    expect(BUCKET_ORDER).toEqual([
      "cash",
      "investments",
      "retirement",
      "real_estate",
      "debt",
      "uncategorized",
    ]);
  });

  it("has a human label for every bucket and type", () => {
    for (const b of BUCKET_ORDER) expect(ACCOUNT_BUCKET_LABELS[b]).toBeTruthy();
    for (const t of ALL_TYPES) expect(ACCOUNT_TYPE_LABELS[t]).toBeTruthy();
    expect(ACCOUNT_BUCKET_LABELS.real_estate).toBe("Real Estate");
    expect(ACCOUNT_TYPE_LABELS["401k"]).toBe("401(k)");
    expect(ACCOUNT_TYPE_LABELS.traditional_ira).toBe("Traditional IRA");
  });
});

describe("isValidAccountType", () => {
  it("accepts known types", () => {
    for (const t of ALL_TYPES) expect(isValidAccountType(t)).toBe(true);
  });
  it("rejects unknown / non-string values", () => {
    expect(isValidAccountType("savings")).toBe(false);
    expect(isValidAccountType("")).toBe(false);
    expect(isValidAccountType(null)).toBe(false);
    expect(isValidAccountType(42)).toBe(false);
    expect(isValidAccountType(undefined)).toBe(false);
  });
});

describe("getBucketForType / isLiability", () => {
  it("resolves a type to its bucket", () => {
    expect(getBucketForType("brokerage")).toBe("investments");
    expect(getBucketForType("401k")).toBe("retirement");
    expect(getBucketForType("credit_card")).toBe("debt");
  });
  it("treats only the debt bucket as a liability", () => {
    expect(isLiability("debt")).toBe(true);
    expect(isLiability("cash")).toBe(false);
    expect(isLiability("investments")).toBe(false);
    expect(isLiability("retirement")).toBe(false);
    expect(isLiability("real_estate")).toBe(false);
  });
});

describe("computeNetWorth", () => {
  it("returns all zeros for no accounts", () => {
    expect(computeNetWorth([])).toEqual({ totalAssets: 0, totalLiabilities: 0, netWorth: 0 });
  });

  it("adds asset buckets and subtracts the debt bucket", () => {
    const accounts = [
      acct("cash", 5000),
      acct("brokerage", 10000),
      acct("401k", 20000),
      acct("property", 400000),
      acct("credit_card", 2000),   // liability, stored positive
      acct("loan_mortgage", 300000), // liability, stored positive
    ];
    const { totalAssets, totalLiabilities, netWorth } = computeNetWorth(accounts);
    expect(totalAssets).toBe(435000);
    expect(totalLiabilities).toBe(302000);
    expect(netWorth).toBe(133000);
  });

  it("goes negative when debts exceed assets", () => {
    const { netWorth } = computeNetWorth([acct("cash", 1000), acct("credit_card", 5000)]);
    expect(netWorth).toBe(-4000);
  });
});

describe("groupAccountsByBucket", () => {
  it("orders groups by BUCKET_ORDER and omits empty buckets", () => {
    const groups = groupAccountsByBucket([
      acct("credit_card", 2000),
      acct("cash", 5000),
      acct("brokerage", 10000),
    ]);
    expect(groups.map((g) => g.bucket)).toEqual(["cash", "investments", "debt"]);
  });

  it("computes bucketTotal and carries the bucket label", () => {
    const groups = groupAccountsByBucket([
      acct("brokerage", 10000),
      acct("rsu", 5000),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].bucket).toBe("investments");
    expect(groups[0].label).toBe("Investments");
    expect(groups[0].bucketTotal).toBe(15000);
    expect(groups[0].accounts).toHaveLength(2);
  });

  it("returns an empty array for no accounts", () => {
    expect(groupAccountsByBucket([])).toEqual([]);
  });
});

// 20c — computeNetWorthSeries rounded each point to the cent, with a thorough
// comment explaining why (including the -0 guard). computeNetWorth summed
// floats with no rounding at all, so the chart's last point and the summary
// card could differ by a rounding step on the same data.
//
// Uses the file's own acct(type, balance) helper and real AccountType values;
// "checking" is not one of them (the cash-bucket type is "cash"), and an
// unrecognized type silently lands in the asset branch.
describe("computeNetWorth rounding", () => {
  it("snaps totals to the cent instead of leaking float dust", () => {
    // 0.1 + 0.2 === 0.30000000000000004
    const result = computeNetWorth([acct("cash", 0.1), acct("brokerage", 0.2)]);

    expect(result.totalAssets).toBe(0.3);
    expect(result.netWorth).toBe(0.3);
  });

  it("never produces -0, which renders as \"-$0.00\"", () => {
    const result = computeNetWorth([
      acct("cash", 0.3),
      acct("brokerage", -0.1),
      acct("hsa", -0.2),
    ]);

    expect(Object.is(result.totalAssets, -0)).toBe(false);
    expect(Object.is(result.netWorth, -0)).toBe(false);
    expect(result.netWorth).toBe(0);
  });

  it("rounds liabilities and the net independently of the assets total", () => {
    const result = computeNetWorth([
      acct("cash", 1000.005),
      acct("credit_card", 0.005),
    ]);

    expect(result.totalAssets).toBe(1000.01);
    expect(result.totalLiabilities).toBe(0.01);
    expect(result.netWorth).toBe(1000);
  });
});

describe("groupAccountsByBucket rounding", () => {
  it("snaps bucketTotal to the cent", () => {
    const groups = groupAccountsByBucket([acct("cash", 0.1), acct("cash", 0.2)]);

    expect(groups).toHaveLength(1);
    expect(groups[0].bucket).toBe("cash");
    expect(groups[0].bucketTotal).toBe(0.3);
  });

  it("never produces -0 for a bucket that nets to zero", () => {
    const groups = groupAccountsByBucket([
      acct("cash", 0.3, { id: "a" }),
      acct("cash", -0.1, { id: "b" }),
      acct("cash", -0.2, { id: "c" }),
    ]);

    expect(Object.is(groups[0].bucketTotal, -0)).toBe(false);
    expect(groups[0].bucketTotal).toBe(0);
  });
});

// 15c — an unrecognized account used to default to 'cash', which counted it as
// money you have. It is now 'uncategorized': visible, but excluded from every
// total until its owner classifies it. For a net-worth tracker, silently
// inflating the number is the wrong direction to fail in.
describe("uncategorized accounts are excluded from totals", () => {
  it("does not count an uncategorized balance as an asset", () => {
    const result = computeNetWorth([
      acct("cash", 100),
      acct("uncategorized", 999),
    ]);

    expect(result.totalAssets).toBe(100);
    expect(result.netWorth).toBe(100);
  });

  it("does not count it as a liability either", () => {
    const result = computeNetWorth([
      acct("cash", 100),
      acct("uncategorized", -999),
    ]);

    expect(result.totalLiabilities).toBe(0);
    expect(result.netWorth).toBe(100);
  });

  it("is not a liability bucket", () => {
    expect(isLiability(getBucketForType("uncategorized"))).toBe(false);
  });

  // Still visible on the page — excluded from the math, not hidden from the
  // user, or they could never fix it.
  it("still groups for display, with its own bucket", () => {
    const groups = groupAccountsByBucket([
      acct("cash", 100),
      acct("uncategorized", 999),
    ]);

    const uncategorized = groups.find((g) => g.bucket === "uncategorized");
    expect(uncategorized).toBeDefined();
    expect(uncategorized!.accounts).toHaveLength(1);
    expect(uncategorized!.bucketTotal).toBe(999);
  });

  // It sorts last so the page reads assets, debt, then "needs attention".
  it("sorts after every real bucket", () => {
    expect(BUCKET_ORDER[BUCKET_ORDER.length - 1]).toBe("uncategorized");
  });
});

// Hidden from net worth is the owner's choice to leave a real, classified
// account out of every total: a balance they track but don't count as theirs.
describe("accounts hidden from net worth are excluded from totals", () => {
  it("leaves a hidden asset out of total assets and net worth", () => {
    const result = computeNetWorth([
      acct("cash", 100),
      acct("brokerage", 5000, { hiddenFromNetWorth: true }),
    ]);

    expect(result).toEqual({ totalAssets: 100, totalLiabilities: 0, netWorth: 100 });
  });

  it("leaves a hidden debt out of total liabilities", () => {
    const result = computeNetWorth([
      acct("cash", 100),
      acct("credit_card", 400, { hiddenFromNetWorth: true }),
    ]);

    expect(result).toEqual({ totalAssets: 100, totalLiabilities: 0, netWorth: 100 });
  });

  // It stays in its bucket so its owner can find it and count it again; only
  // the bucket's total leaves it out, so the bucket totals still add up to
  // the cards above them.
  it("keeps a hidden account in its bucket but out of the bucket total", () => {
    const groups = groupAccountsByBucket([
      acct("cash", 100, { id: "counted" }),
      acct("cash", 250, { id: "hidden", hiddenFromNetWorth: true }),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].accounts.map((a) => a.id)).toEqual(["counted", "hidden"]);
    expect(groups[0].bucketTotal).toBe(100);
  });
});

// The dropped account takes the slot of the one it was dropped on, whichever
// direction it travelled.
describe("moveAccount", () => {
  it.each([
    ["down onto the last", "a", "c", ["b", "c", "a"]],
    ["down one", "a", "b", ["b", "a", "c"]],
    ["up onto the first", "c", "a", ["c", "a", "b"]],
    ["up one", "c", "b", ["a", "c", "b"]],
    ["onto itself", "b", "b", ["a", "b", "c"]],
  ])("moves %s", (_label, dragged, target, want) => {
    expect(moveAccount(["a", "b", "c"], dragged, target)).toEqual(want);
  });

  it("leaves the order alone when either id isn't in it", () => {
    expect(moveAccount(["a", "b"], "x", "a")).toEqual(["a", "b"]);
    expect(moveAccount(["a", "b"], "a", "x")).toEqual(["a", "b"]);
  });
});
