import { describe, it, expect } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import ProjectionsClient from "./ProjectionsClient";
import { defaultProjectionLevers, runScenarios } from "@/lib/projection-levers";
import type { ReadyProjectionLevers } from "@/lib/projection-levers";
import { formatUsd } from "@/lib/money";
import type { FireInputs, ProjectionInputs } from "@/lib/types";

// Synthetic round numbers only (CLAUDE.md: real balances never appear in
// source, tests or commits).
function makeFire(overrides: Partial<FireInputs> = {}): FireInputs {
  return {
    asOf: "2026-01-15",
    age: 35,
    targetRetirementAge: 50,
    portfolio: { total: 300_000, cash: 20_000, investments: 180_000, retirement: 100_000, creditCardDebt: 0 },
    spending: {
      annualSpending: 48_000,
      regularAnnual: 48_000,
      amortizedAnnual: 0,
      months: 24,
      fromMonth: "2024-01",
      toMonth: "2025-12",
      cpiThrough: "2025-09",
      amortized: [],
    },
    grossIncome: 150_000,
    excludedPassiveIncome: 0,
    cashIncome: 150_000,
    takeHome: { annual: 90_000, months: 12 },
    payrollDeductions: 22_500,
    employerMatch: 4_500,
    derivedTaxRatePct: 25,
    profileRealReturnPct: 5,
    profileInflationPct: 3,
    profileSafeWithdrawalRatePct: 4,
    ...overrides,
  };
}

// 300,000 investable + a 500,000 duplex - a 300,000 mortgage = 500,000 today.
function makeInputs(fireOverrides: Partial<FireInputs> = {}): ProjectionInputs {
  return {
    fire: makeFire(fireOverrides),
    rentalIncome: 12_000,
    rentalStreams: [{ label: null, annualAmount: 12_000, propertyName: "Rental duplex", counted: true }],
    properties: [{ id: "p1", name: "Rental duplex", value: 500_000, appreciationRatePct: 4 }],
    otherNonInvestable: -300_000,
    startYear: 2026,
    actualSeries: [
      { date: "2024-01-31", value: 380_000 },
      { date: "2025-01-31", value: 440_000 },
      { date: "2026-01-15", value: 500_000 },
    ],
  };
}

function renderReady(fireOverrides: Partial<FireInputs> = {}) {
  const inputs = makeInputs(fireOverrides);
  return { inputs, ...render(<ProjectionsClient page={{ state: "ready", inputs }} />) };
}

// The headline cards are named regions, so a figure is looked up inside its
// card: the tables below print the same numbers.
function card(name: string) {
  return within(screen.getByRole("region", { name }));
}

function ready(inputs: ProjectionInputs, patch: Partial<ReadyProjectionLevers> = {}): ReadyProjectionLevers {
  return { ...(defaultProjectionLevers(inputs) as ReadyProjectionLevers), ...patch };
}

describe("ProjectionsClient", () => {
  it("pre-fills from the inputs", () => {
    const { inputs } = renderReady();
    expect(screen.getByRole("heading", { level: 1, name: "Net Worth Projections" })).toBeInTheDocument();
    expect(card("Today's net worth").getByText(formatUsd(500_000, { wholeDollars: true }))).toBeInTheDocument();

    expect(screen.getByLabelText("Real return")).toHaveValue("5");
    expect(screen.getByLabelText("Annual spending")).toHaveValue("48000");
    expect(screen.getByLabelText("Effective tax rate")).toHaveValue("25");
    expect(screen.getByLabelText("Retirement age")).toHaveValue("50");

    // The Base scenario's figures at retirement and at the end of the horizon.
    const base = runScenarios(inputs, ready(inputs)).Base;
    const atRetirement = card("Net worth at retirement");
    expect(atRetirement.getByText(formatUsd(base.points[15].netWorth, { wholeDollars: true }))).toBeInTheDocument();
    expect(atRetirement.getByText("2041 (age 50)")).toBeInTheDocument();
    expect(card("Net worth in 2126").getByText(formatUsd(base.points[100].netWorth, { wholeDollars: true }))).toBeInTheDocument();

    const lasts = card("Money lasts").getByText("Past 2126");
    expect(lasts).toHaveAttribute("data-state", "lasts");
  });

  it("switches between chart and table", () => {
    renderReady();
    const chartTab = screen.getByRole("tab", { name: "Chart" });
    const tableTab = screen.getByRole("tab", { name: "Table" });
    expect(chartTab).toHaveAttribute("aria-selected", "true");
    expect(chartTab).toHaveAttribute("data-state", "active");
    expect(tableTab).toHaveAttribute("aria-selected", "false");

    const panel = () => within(screen.getByRole("tabpanel"));
    expect(panel().getByRole("img")).toBeInTheDocument();
    expect(panel().queryByRole("table")).not.toBeInTheDocument();

    fireEvent.click(tableTab);
    expect(tableTab).toHaveAttribute("aria-selected", "true");
    expect(chartTab).toHaveAttribute("aria-selected", "false");
    expect(screen.getByRole("tabpanel").querySelectorAll("tbody tr")).toHaveLength(101);
    expect(panel().queryByRole("img")).not.toBeInTheDocument();

    fireEvent.click(chartTab);
    expect(panel().getByRole("img")).toBeInTheDocument();
    expect(panel().queryByRole("table")).not.toBeInTheDocument();
  });

  it("retirement-age slider moves the retirement card and the marked table row", () => {
    const { inputs, container } = renderReady();
    fireEvent.change(screen.getByLabelText("Retirement age"), { target: { value: "60" } });

    const base = runScenarios(inputs, ready(inputs, { targetRetirementAge: 60 })).Base;
    const atRetirement = card("Net worth at retirement");
    expect(atRetirement.getByText("2051 (age 60)")).toBeInTheDocument();
    expect(atRetirement.getByText(formatUsd(base.points[25].netWorth, { wholeDollars: true }))).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Table" }));
    const marked = container.querySelectorAll("tr[data-retirement-year]");
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveAttribute("data-year", "2051");
  });

  it("raising spending can make the money run out", () => {
    const { inputs } = renderReady();
    expect(card("Money lasts").getByText("Past 2126")).toHaveAttribute("data-state", "lasts");

    // The top of the spending slider: twice the measured baseline.
    fireEvent.change(screen.getByLabelText("Annual spending"), { target: { value: "96000" } });

    const base = runScenarios(inputs, ready(inputs, { annualSpending: 96_000 })).Base;
    expect(base.runsOutAtIndex).not.toBeNull();
    const out = base.runsOutAtIndex as number;
    const text = `Runs out in ${2026 + out} (age ${Math.floor(35 + out)})`;
    const lasts = card("Money lasts").getByText(text);
    expect(lasts).toHaveAttribute("data-state", "runs-out");
  });

  it("reset restores the defaults", () => {
    renderReady();
    const reset = screen.getByRole("button", { name: "Reset to defaults" });
    expect(reset).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Real return"), { target: { value: "7" } });
    fireEvent.change(screen.getByLabelText("Retirement age"), { target: { value: "55" } });
    expect(reset).toBeEnabled();
    expect(screen.getByLabelText("Real return").closest("[data-modified]")).toHaveAttribute("data-modified", "true");

    fireEvent.click(reset);

    expect(screen.getByLabelText("Real return")).toHaveValue("5");
    expect(screen.getByLabelText("Retirement age")).toHaveValue("50");
    expect(screen.getByLabelText("Real return").closest("[data-modified]")).toHaveAttribute("data-modified", "false");
    expect(reset).toBeDisabled();
  });

  describe("without a derived tax rate", () => {
    const TAX_PROMPT = "Effective tax rate (%)";

    // fireEvent.submit rather than a click: happy-dom does not always turn a
    // button click into a form submit (see CLAUDE.md).
    function submitTaxRate(value: string) {
      fireEvent.change(screen.getByLabelText(TAX_PROMPT), { target: { value } });
      const form = screen.getByLabelText(TAX_PROMPT).closest("form");
      if (!form) throw new Error("The tax prompt is not a form");
      fireEvent.submit(form);
    }

    it("asks for the tax rate when it can't be derived", () => {
      renderReady({ derivedTaxRatePct: null });
      expect(screen.getByText("We couldn't estimate this from your transactions.")).toBeInTheDocument();
      expect(screen.queryByRole("region", { name: "Today's net worth" })).not.toBeInTheDocument();
      expect(screen.queryByRole("slider")).not.toBeInTheDocument();

      submitTaxRate("25");

      expect(card("Today's net worth").getByText(formatUsd(500_000, { wholeDollars: true }))).toBeInTheDocument();
      expect(screen.getByLabelText("Effective tax rate")).toHaveValue("25");
      expect(screen.queryByLabelText(TAX_PROMPT)).not.toBeInTheDocument();
    });

    it("keeps a submitted rate through Reset to defaults", () => {
      renderReady({ derivedTaxRatePct: null });
      submitTaxRate("25");

      const reset = screen.getByRole("button", { name: "Reset to defaults" });
      expect(reset).toBeDisabled();
      fireEvent.change(screen.getByLabelText("Effective tax rate"), { target: { value: "30" } });
      fireEvent.click(reset);

      expect(screen.getByLabelText("Effective tax rate")).toHaveValue("25");
      expect(screen.queryByLabelText(TAX_PROMPT)).not.toBeInTheDocument();
    });
  });

  it("empty states link to the page that fixes them", () => {
    const { unmount } = render(<ProjectionsClient page={{ state: "no-profile" }} />);
    expect(screen.getByRole("link", { name: /Financial Profile/ })).toHaveAttribute("href", "/financial-profile");
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    unmount();

    render(<ProjectionsClient page={{ state: "no-spending" }} />);
    expect(screen.getByRole("link", { name: /transactions/ })).toHaveAttribute("href", "/transactions");
  });
});
