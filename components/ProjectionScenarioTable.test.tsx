import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import ProjectionScenarioTable from "./ProjectionScenarioTable";
import { formatUsd } from "@/lib/money";
import type { ProjectionLevers, ProjectionPoint, ProjectionRun } from "@/lib/types";
import type { ProjectionScenario } from "@/lib/projection-levers";

const whole = (n: number) => formatUsd(n, { wholeDollars: true });

// Synthetic round numbers only (public repo).

const LEVERS: ProjectionLevers = {
  realReturnPct: 5,
  annualSpending: 45_000,
  effectiveTaxRatePct: 25,
  targetRetirementAge: 65,
};

// Net worth is start + perYear × index, peaking at `peakAt`. The investable
// balance is floored to 0 from `runsOutAtIndex`.
function makeRun(start: number, perYear: number, peakAt: number, runsOutAtIndex: number | null): ProjectionRun {
  const points: ProjectionPoint[] = Array.from({ length: 101 }, (_, index) => {
    const climbing = Math.min(index, peakAt);
    const netWorth = start + perYear * climbing - (index > peakAt ? 1_000 * (index - peakAt) : 0);
    return { index, investable: netWorth, realEstate: 0, otherNonInvestable: 0, netWorth };
  });
  return { points, runsOutAtIndex, peak: points[peakAt] };
}

function makeRuns(): Record<ProjectionScenario, ProjectionRun> {
  return {
    Conservative: makeRun(100_000, 5_000, 25, 60),
    Base: makeRun(100_000, 10_000, 30, null),
    Optimistic: makeRun(100_000, 20_000, 100, null),
  };
}

function renderTable() {
  const utils = render(
    <ProjectionScenarioTable runs={makeRuns()} levers={LEVERS} startYear={2026} age={40} retirementIndex={25} />,
  );
  const row = (scenario: string) => {
    const el = utils.container.querySelector<HTMLElement>(`tr[data-scenario="${scenario}"]`);
    if (!el) throw new Error(`no row ${scenario}`);
    return within(el);
  };
  return { ...utils, row };
}

describe("ProjectionScenarioTable", () => {
  it("has one row per scenario, with the columns the summary needs", () => {
    const { container } = renderTable();
    expect(container.querySelectorAll("tbody tr")).toHaveLength(3);
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Scenario",
      "Real return",
      "Net worth at retirement",
      "Peak",
      "Runs out",
      "Net worth in 2126",
    ]);
  });

  it("shows each scenario's real return, two points either side of the base", () => {
    const { row } = renderTable();
    expect(row("Conservative").getByText("3%")).toBeInTheDocument();
    expect(row("Base").getByText("5%")).toBeInTheDocument();
    expect(row("Optimistic").getByText("7%")).toBeInTheDocument();
  });

  it("shows net worth at retirement, the peak with its year, and the final year", () => {
    const { row } = renderTable();
    // Base: index 25 is 100,000 + 250,000; peak at index 30 is 400,000 in 2056;
    // index 100 is 400,000 less 70 years of 1,000.
    const base = row("Base");
    expect(base.getByText(whole(350_000))).toBeInTheDocument();
    expect(base.getByText(`${whole(400_000)} (2056)`)).toBeInTheDocument();
    expect(base.getByText(whole(330_000))).toBeInTheDocument();
  });

  it("says 'Lasts past 2126' when a scenario never runs out", () => {
    const { row } = renderTable();
    expect(row("Base").getByText("Lasts past 2126")).toBeInTheDocument();
    expect(row("Optimistic").getByText("Lasts past 2126")).toBeInTheDocument();
  });

  it("says the year and age a scenario runs out", () => {
    const { row } = renderTable();
    expect(row("Conservative").getByText("2086 (age 100)")).toBeInTheDocument();
  });
});
