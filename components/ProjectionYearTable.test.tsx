import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import ProjectionYearTable from "./ProjectionYearTable";
import { formatUsd } from "@/lib/money";
import type { ProjectionPoint, ProjectionRun } from "@/lib/types";
import type { ProjectionScenario } from "@/lib/projection-levers";

const whole = (n: number) => formatUsd(n, { wholeDollars: true });

// Synthetic round numbers only (public repo).

// A 101-point run growing `perYear` a year from `start`. From `ranOutAt` on,
// the investable balance is 0 but a $200,000 property keeps net worth up, the
// way a spent-down portfolio still leaves property behind.
function makeRun(start: number, perYear: number, ranOutAt: number | null = null): ProjectionRun {
  const points: ProjectionPoint[] = Array.from({ length: 101 }, (_, index) => {
    const out = ranOutAt !== null && index >= ranOutAt;
    const investable = out ? 0 : start + perYear * index;
    const realEstate = 200_000;
    return { index, investable, realEstate, otherNonInvestable: 0, netWorth: investable + realEstate };
  });
  return { points, runsOutAtIndex: ranOutAt, peak: points[0] };
}

function makeRuns(ranOut: Partial<Record<ProjectionScenario, number>> = {}): Record<ProjectionScenario, ProjectionRun> {
  return {
    Conservative: makeRun(100_000, 5_000, ranOut.Conservative ?? null),
    Base: makeRun(100_000, 10_000, ranOut.Base ?? null),
    Optimistic: makeRun(100_000, 20_000, ranOut.Optimistic ?? null),
  };
}

function renderTable(ranOut: Partial<Record<ProjectionScenario, number>> = {}) {
  const utils = render(
    <ProjectionYearTable runs={makeRuns(ranOut)} startYear={2026} age={40} retirementIndex={25} />,
  );
  const row = (year: number): HTMLElement => {
    const el = utils.container.querySelector<HTMLElement>(`tr[data-year="${year}"]`);
    if (!el) throw new Error(`no row for ${year}`);
    return el;
  };
  return { ...utils, row };
}

describe("ProjectionYearTable", () => {
  it("has the five columns", () => {
    renderTable();
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual(["Year", "Age", "Conservative", "Base", "Optimistic"]);
  });

  it("the year table has 101 rows ending in startYear + 100", () => {
    const { container, row } = renderTable();
    const rows = container.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(101);
    expect(rows[0]).toHaveAttribute("data-year", "2026");
    expect(rows[100]).toHaveAttribute("data-year", "2126");
    expect(within(row(2126)).getByText("2126")).toBeInTheDocument();
    // Row k is year startYear + k at age + k.
    expect(within(row(2126)).getByText("140")).toBeInTheDocument();
  });

  it("shows each scenario's net worth in dollars", () => {
    const { row } = renderTable();
    // Index 3: 100,000 + 3 × per-year, plus the 200,000 property.
    const cells = within(row(2029)).getAllByRole("cell");
    expect(cells.map((c) => c.textContent)).toEqual([
      "2029",
      "43",
      whole(315_000),
      whole(330_000),
      whole(360_000),
    ]);
  });

  it("floors a fractional age, as the FIRE page does", () => {
    const { container } = render(
      <ProjectionYearTable runs={makeRuns()} startYear={2026} age={40.7} retirementIndex={25} />,
    );
    const first = container.querySelector("tbody tr");
    expect(within(first as HTMLElement).getByText("40")).toBeInTheDocument();
  });

  it("marks the retirement year", () => {
    const { container, row } = renderTable();
    const marked = container.querySelectorAll('[data-retirement-year="true"]');
    expect(marked).toHaveLength(1);
    expect(marked[0]).toBe(row(2051));
    expect(within(row(2051)).getByText("Retirement")).toBeInTheDocument();
    expect(screen.getAllByText("Retirement")).toHaveLength(1);
  });

  it("marks ran-out cells", () => {
    const { container, row } = renderTable({ Conservative: 30 });
    const ranOut = container.querySelectorAll('[data-ran-out="true"]');
    // Conservative only, index 30 through 100.
    expect(ranOut).toHaveLength(71);
    const cells = within(row(2056)).getAllByRole("cell");
    expect(cells[2]).toHaveAttribute("data-ran-out", "true");
    expect(cells[3]).not.toHaveAttribute("data-ran-out", "true");
    // Property keeps net worth up, so the figure still shows.
    expect(cells[2]).toHaveTextContent(whole(200_000));
    // The year before it ran out is not marked.
    expect(within(row(2055)).getAllByRole("cell")[2]).not.toHaveAttribute("data-ran-out", "true");
  });

  it("does not mark a zero portfolio that never runs out", () => {
    // A zero start with positive contributions is not a run-out; only a run
    // that was floored (runsOutAtIndex) marks its cells.
    const zeroStart = (): ProjectionRun => {
      const points: ProjectionPoint[] = Array.from({ length: 101 }, (_, index) => ({
        index,
        investable: index === 0 ? 0 : 1_000 * index,
        realEstate: 0,
        otherNonInvestable: 0,
        netWorth: index === 0 ? 0 : 1_000 * index,
      }));
      return { points, runsOutAtIndex: null, peak: points[100] };
    };
    const { container } = render(
      <ProjectionYearTable
        runs={{ Conservative: zeroStart(), Base: zeroStart(), Optimistic: zeroStart() }}
        startYear={2026}
        age={40}
        retirementIndex={25}
      />,
    );
    expect(container.querySelectorAll('[data-ran-out="true"]')).toHaveLength(0);
  });

  it("keeps the header visible while the body scrolls", () => {
    const { container } = renderTable();
    expect(container.querySelector("thead")).toHaveClass("sticky", "top-0");
    expect(container.querySelector("thead")?.closest("div")).toHaveClass("overflow-y-auto");
  });
});
