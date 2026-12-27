import { describe, it, expect } from "vitest";
import { annualContribution, defaultLevers, hasTaxRate } from "./fire-levers";
import {
  defaultProjectionLevers,
  hasProjectionTaxRate,
  projectionLeverRanges,
  realAppreciation,
  retiredContribution,
  retirementIndex,
  runScenarios,
  scenarioRealReturn,
  type ReadyProjectionLevers,
} from "./projection-levers";
import type { FireInputs, ProjectionInputs, ProjectionLevers } from "./types";

// Synthetic fixtures only (public repo): invented round amounts.

function fireInputs(overrides: Partial<FireInputs> = {}): FireInputs {
  return {
    asOf: "2026-10-01",
    age: 35,
    targetRetirementAge: 55,
    portfolio: { total: 500_000, cash: 50_000, investments: 250_000, retirement: 200_000, creditCardDebt: 0 },
    spending: {
      annualSpending: 45_000,
      regularAnnual: 45_000,
      amortizedAnnual: 0,
      months: 24,
      fromMonth: "2024-10",
      toMonth: "2026-09",
      cpiThrough: "2026-09",
      amortized: [],
    },
    grossIncome: 112_000,
    excludedPassiveIncome: 0,
    cashIncome: 112_000,
    takeHome: null,
    payrollDeductions: 0,
    employerMatch: 3_000,
    derivedTaxRatePct: 25,
    profileRealReturnPct: 5,
    profileInflationPct: 3,
    profileSafeWithdrawalRatePct: 4,
    ...overrides,
  };
}

function projectionInputs(overrides: Partial<ProjectionInputs> = {}): ProjectionInputs {
  return {
    fire: fireInputs(),
    rentalIncome: 12_000,
    rentalStreams: [],
    properties: [{ id: "p1", name: "Rental duplex", value: 400_000, appreciationRatePct: 4 }],
    otherNonInvestable: -150_000,
    startYear: 2026,
    actualSeries: [],
    ...overrides,
  };
}

function ready(overrides: Partial<ProjectionLevers> = {}): ReadyProjectionLevers {
  const levers = { ...defaultProjectionLevers(projectionInputs()), ...overrides };
  if (!hasProjectionTaxRate(levers)) throw new Error("fixture needs a tax rate");
  return levers;
}

describe("defaultProjectionLevers", () => {
  it("defaults come from the profile and the spending baseline", () => {
    expect(defaultProjectionLevers(projectionInputs())).toEqual({
      realReturnPct: 5,
      annualSpending: 45_000,
      effectiveTaxRatePct: 25,
      targetRetirementAge: 55,
    });
  });

  it("defaults the tax rate to 0 when the profile declares no income", () => {
    const inputs = projectionInputs({ fire: fireInputs({ grossIncome: 0, cashIncome: 0, derivedTaxRatePct: null }) });
    const levers = defaultProjectionLevers(inputs);
    expect(levers.effectiveTaxRatePct).toBe(0);
    expect(hasProjectionTaxRate(levers)).toBe(true);
  });

  it("carries a missing derived tax rate through as null", () => {
    const inputs = projectionInputs({ fire: fireInputs({ derivedTaxRatePct: null }) });
    expect(defaultProjectionLevers(inputs).effectiveTaxRatePct).toBeNull();
    expect(hasProjectionTaxRate(defaultProjectionLevers(inputs))).toBe(false);
  });
});

describe("scenarioRealReturn", () => {
  it("scenarios are base minus and plus two points", () => {
    const levers = ready({ realReturnPct: 5 });
    expect(scenarioRealReturn(levers, "Conservative")).toBeCloseTo(0.03, 12);
    expect(scenarioRealReturn(levers, "Base")).toBeCloseTo(0.05, 12);
    expect(scenarioRealReturn(levers, "Optimistic")).toBeCloseTo(0.07, 12);
  });
});

describe("realAppreciation", () => {
  it("a nominal rate below inflation is a negative real rate", () => {
    expect(realAppreciation(2, 3)).toBeCloseTo(-0.0097, 4);
  });

  it("an unset appreciation rate is zero real", () => {
    expect(realAppreciation(null, 3)).toBe(0);
  });

  it("a nominal rate equal to inflation is zero real", () => {
    expect(realAppreciation(3, 3)).toBeCloseTo(0, 12);
  });
});

describe("retirementIndex", () => {
  it("retirement index rounds up a part year and is never negative", () => {
    expect(retirementIndex(35, 55)).toBe(20);
    expect(retirementIndex(35, 55.5)).toBe(21);
    expect(retirementIndex(55, 55)).toBe(0);
    expect(retirementIndex(60, 55)).toBe(0);
  });
});

describe("contributions", () => {
  it("the retired contribution keeps rental income and drops the match", () => {
    // 12,000 rent at 25% tax leaves 9,000; 45,000 spending takes it negative.
    expect(retiredContribution(projectionInputs(), ready())).toBe(9_000 - 45_000);
    const noMatch = projectionInputs({ fire: fireInputs({ employerMatch: 0 }) });
    expect(retiredContribution(projectionInputs(), ready())).toBe(retiredContribution(noMatch, ready()));
  });

  it("the working contribution matches the FIRE page", () => {
    const inputs = projectionInputs();
    const levers = ready({ annualSpending: 52_000, effectiveTaxRatePct: 30 });
    const fireLevers = {
      ...defaultLevers(inputs.fire),
      annualSpending: 52_000,
      effectiveTaxRatePct: 30,
    };
    if (!hasTaxRate(fireLevers)) throw new Error("fixture needs a tax rate");
    const expected = annualContribution(inputs.fire, fireLevers);
    expect(expected).not.toBe(0);

    const runs = runScenarios(inputs, levers);
    // Year 1 of a working run is start × (1 + r) + C × √(1 + r).
    const r = scenarioRealReturn(levers, "Base");
    const year1 = runs.Base.points[1].investable;
    expect(year1).toBeCloseTo(inputs.fire.portfolio.total * (1 + r) + expected * Math.sqrt(1 + r), 6);
  });
});

describe("runScenarios", () => {
  it("runs three scenarios over 100 years from today's investable total", () => {
    const inputs = projectionInputs();
    const runs = runScenarios(inputs, ready());
    expect(Object.keys(runs)).toEqual(["Conservative", "Base", "Optimistic"]);
    expect(runs.Base.points).toHaveLength(101);
    expect(runs.Base.points[0].investable).toBe(500_000);
    expect(runs.Base.points[0].realEstate).toBe(400_000);
    expect(runs.Base.points[0].otherNonInvestable).toBe(-150_000);
    expect(runs.Conservative.points[30].netWorth).toBeLessThan(runs.Base.points[30].netWorth);
    expect(runs.Optimistic.points[30].netWorth).toBeGreaterThan(runs.Base.points[30].netWorth);
  });

  it("grows a property at its appreciation net of the profile's inflation", () => {
    const inputs = projectionInputs();
    const runs = runScenarios(inputs, ready());
    const expected = 400_000 * (realAppreciation(4, 3) + 1);
    expect(runs.Base.points[1].realEstate).toBeCloseTo(expected, 6);
  });

  it("switches to the retired contribution at the target age", () => {
    const inputs = projectionInputs();
    const runs = runScenarios(inputs, ready({ realReturnPct: 0, targetRetirementAge: 36 }));
    const retired = retiredContribution(inputs, ready({ realReturnPct: 0, targetRetirementAge: 36 }));
    const working = runs.Base.points[1].investable - runs.Base.points[0].investable;
    expect(runs.Base.points[2].investable - runs.Base.points[1].investable).toBeCloseTo(retired, 6);
    expect(working).not.toBeCloseTo(retired, 0);
  });
});

describe("projectionLeverRanges", () => {
  it("uses the fixed bounds when the defaults fit", () => {
    const inputs = projectionInputs();
    const ranges = projectionLeverRanges(inputs, defaultProjectionLevers(inputs));
    expect(ranges.realReturnPct).toEqual({ min: -2, max: 10, step: 0.1 });
    expect(ranges.effectiveTaxRatePct).toEqual({ min: 0, max: 60, step: 0.5 });
    expect(ranges.targetRetirementAge).toEqual({ min: 35, max: 80, step: 1 });
    // Twice $45,000, already a multiple of $1,000.
    expect(ranges.annualSpending).toEqual({ min: 0, max: 90_000, step: 100 });
  });

  it("rounds the spending maximum up to the next thousand, with a floor of one thousand", () => {
    const odd = projectionInputs({ fire: fireInputs({ spending: { ...fireInputs().spending, annualSpending: 45_300 } }) });
    expect(projectionLeverRanges(odd, defaultProjectionLevers(odd)).annualSpending.max).toBe(91_000);
    const none = projectionInputs({ fire: fireInputs({ spending: { ...fireInputs().spending, annualSpending: 0 } }) });
    expect(projectionLeverRanges(none, defaultProjectionLevers(none)).annualSpending.max).toBe(1_000);
  });

  it("stretches to hold the default and the current value", () => {
    const inputs = projectionInputs();
    const defaults = defaultProjectionLevers(inputs);
    const current = { ...defaults, realReturnPct: 12.3, annualSpending: 150_000, targetRetirementAge: 30, effectiveTaxRatePct: 65 };
    const ranges = projectionLeverRanges(inputs, defaults, current);
    expect(ranges.realReturnPct.max).toBe(12.3);
    expect(ranges.annualSpending.max).toBe(150_000);
    expect(ranges.targetRetirementAge.min).toBe(30);
    expect(ranges.effectiveTaxRatePct.max).toBe(65);
    // A default outside the bounds is held too.
    const low = projectionLeverRanges(inputs, { ...defaults, realReturnPct: -3 });
    expect(low.realReturnPct.min).toBe(-3);
  });

  it("holds a target age below the current age", () => {
    const inputs = projectionInputs();
    const defaults = { ...defaultProjectionLevers(inputs), targetRetirementAge: 30 };
    expect(projectionLeverRanges(inputs, defaults).targetRetirementAge.min).toBe(30);
  });
});
