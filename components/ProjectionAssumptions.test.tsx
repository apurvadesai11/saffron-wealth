import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import ProjectionAssumptions from "./ProjectionAssumptions";
import type { FireInputs, ProjectionInputs } from "@/lib/types";
import { defaultProjectionLevers, type ReadyProjectionLevers } from "@/lib/projection-levers";

// Synthetic round numbers only (public repo): generic names, rates like 3% and 4%.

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
    employerMatch: 0,
    derivedTaxRatePct: 25,
    profileRealReturnPct: 5,
    profileInflationPct: 3,
    profileSafeWithdrawalRatePct: 4,
    ...overrides,
  };
}

function makeInputs(overrides: Partial<ProjectionInputs> = {}): ProjectionInputs {
  return {
    fire: fireInputs(),
    rentalIncome: 12_000,
    rentalStreams: [{ label: "Duplex rent", annualAmount: 12_000, propertyName: "Rental duplex", counted: true }],
    properties: [{ id: "p1", name: "Rental duplex", value: 400_000, appreciationRatePct: 4 }],
    otherNonInvestable: -150_000,
    startYear: 2026,
    actualSeries: [],
    ...overrides,
  };
}

function setup(inputs: ProjectionInputs = makeInputs(), overrides: Partial<ReadyProjectionLevers> = {}) {
  const defaults = defaultProjectionLevers(inputs);
  const levers: ReadyProjectionLevers = {
    ...defaults,
    effectiveTaxRatePct: defaults.effectiveTaxRatePct ?? 25,
    ...overrides,
  };
  return render(<ProjectionAssumptions inputs={inputs} levers={levers} defaults={defaults} />);
}

describe("ProjectionAssumptions", () => {
  it("says earned income stops at retirement", () => {
    setup();
    expect(screen.getByText("Earned income stops at your retirement age.")).toBeInTheDocument();
  });

  it("explains the retirement withdrawal and what is not modeled", () => {
    setup();
    expect(
      screen.getByText(
        "After retirement, your spending is withdrawn each year, less rental income. Social Security and taxes on withdrawals are not modeled yet.",
      ),
    ).toBeInTheDocument();
  });

  it("holds loans at today's balance and states the dollars", () => {
    setup();
    expect(screen.getByText("Loans are held at today's balance.")).toBeInTheDocument();
    expect(screen.getByText("All figures are in today's dollars.")).toBeInTheDocument();
  });

  it("lists each property's nominal and real rate", () => {
    setup();
    // 4% nominal at 3% inflation: 1.04 / 1.03 − 1 = 0.97%.
    expect(screen.getByText("Rental duplex: 4% a year, 0.97% after inflation.")).toBeInTheDocument();
  });

  it("names a property with no rate and points to the Net Worth page", () => {
    setup(
      makeInputs({
        properties: [{ id: "p1", name: "Rental duplex", value: 400_000, appreciationRatePct: null }],
      }),
    );
    expect(screen.getByText(/Rental duplex: no appreciation rate set; held at today's value/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Net Worth/ })).toHaveAttribute("href", "/net-worth");
  });

  it("describes a rental stream linked to an active property", () => {
    setup();
    expect(
      screen.getByText("Duplex rent: $12,000 a year from Rental duplex, for as long as you own it"),
    ).toBeInTheDocument();
  });

  it("describes an unlinked rental stream and links to the Financial Profile", () => {
    setup(
      makeInputs({
        rentalStreams: [{ label: "Room rent", annualAmount: 6_000, propertyName: null, counted: true }],
      }),
    );
    expect(screen.getByText(/Room rent: \$6,000 a year, indefinitely \(not linked to a property\)/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Financial Profile/ })).toHaveAttribute("href", "/financial-profile");
  });

  it("says when a rental stream is not counted because its property was removed", () => {
    setup(
      makeInputs({
        rentalStreams: [{ label: "Duplex rent", annualAmount: 12_000, propertyName: "Old duplex", counted: false }],
      }),
    );
    expect(screen.getByText("Duplex rent: not counted, because Old duplex has been removed")).toBeInTheDocument();
  });

  it("calls an unlabelled rental stream Rental income", () => {
    setup(
      makeInputs({
        rentalStreams: [{ label: null, annualAmount: 12_000, propertyName: "Rental duplex", counted: true }],
      }),
    );
    expect(screen.getByText(/^Rental income: \$12,000 a year from Rental duplex/)).toBeInTheDocument();
  });

  it("says where each default came from", () => {
    setup();
    expect(screen.getByText(/5% real/)).toBeInTheDocument();
    expect(screen.getAllByText(/from your Financial Profile/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/measured from your transactions/)).toBeInTheDocument();
    expect(screen.getByText(/estimated from your bank/)).toBeInTheDocument();
  });

  it("says a tax rate was entered by the user when none could be derived", () => {
    setup(makeInputs({ fire: fireInputs({ derivedTaxRatePct: null }) }), { effectiveTaxRatePct: 22 });
    expect(screen.getByText(/entered by you/)).toBeInTheDocument();
  });

  it("flags levers moved off their defaults", () => {
    setup(makeInputs(), { realReturnPct: 6, annualSpending: 50_000, targetRetirementAge: 60, effectiveTaxRatePct: 30 });
    expect(screen.getByText("adjusted by you (was 5%)")).toBeInTheDocument();
    expect(screen.getByText("adjusted by you (measured $45,000)")).toBeInTheDocument();
    expect(screen.getByText("adjusted by you (was 55)")).toBeInTheDocument();
    expect(screen.getByText("adjusted by you (estimate was 25%)")).toBeInTheDocument();
  });
});
