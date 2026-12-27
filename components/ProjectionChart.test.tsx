import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import ProjectionChart, { axisYearTicks, yearFraction } from "./ProjectionChart";
import type { ProjectionPoint, ProjectionRun } from "@/lib/types";
import type { NetWorthPoint } from "@/lib/net-worth-history";
import type { ProjectionScenario } from "@/lib/projection-levers";

// Synthetic round numbers only (CLAUDE.md: real balances never appear in
// source, tests or commits).

// A 101-point run growing `perYear` dollars a year from `start`, optionally
// flooring investable at `runsOutAtIndex` the way the engine does.
function makeRun(start: number, perYear: number, runsOutAtIndex: number | null = null): ProjectionRun {
  const points: ProjectionPoint[] = Array.from({ length: 101 }, (_, index) => {
    const netWorth = start + perYear * index;
    return { index, investable: netWorth, realEstate: 0, otherNonInvestable: 0, netWorth };
  });
  return { points, runsOutAtIndex, peak: points[points.length - 1] };
}

function makeRuns(runsOut: Partial<Record<ProjectionScenario, number>> = {}): Record<ProjectionScenario, ProjectionRun> {
  return {
    Conservative: makeRun(100_000, 5_000, runsOut.Conservative ?? null),
    Base: makeRun(100_000, 10_000, runsOut.Base ?? null),
    Optimistic: makeRun(100_000, 20_000, runsOut.Optimistic ?? null),
  };
}

const ACTUAL: NetWorthPoint[] = [
  { date: "2016-01-01", value: -50_000 },
  { date: "2021-01-01", value: 20_000 },
  { date: "2026-01-01", value: 100_000 },
];

function renderChart(overrides: Partial<React.ComponentProps<typeof ProjectionChart>> = {}) {
  return render(
    <ProjectionChart
      runs={makeRuns()}
      actualSeries={ACTUAL}
      startYear={2026}
      asOf="2026-01-01"
      age={40}
      retirementIndex={25}
      {...overrides}
    />,
  );
}

describe("yearFraction", () => {
  it("is the year plus the share of it elapsed, from the string's own fields", () => {
    expect(yearFraction("2026-01-01")).toBe(2026);
    expect(yearFraction("2026-07-02")).toBeCloseTo(2026 + 182 / 365, 10);
    // 2024 is a leap year: Mar 1 is day 60 (0-based) of 366.
    expect(yearFraction("2024-03-01")).toBeCloseTo(2024 + 60 / 366, 10);
  });
});

describe("axisYearTicks", () => {
  it("steps by 20 years from the start year and ends on start + 100", () => {
    expect(axisYearTicks(2026, 2026)).toEqual([2026, 2046, 2066, 2086, 2106, 2126]);
  });

  it("also labels earlier years that the history reaches back to", () => {
    expect(axisYearTicks(2026, 2000)).toEqual([2006, 2026, 2046, 2066, 2086, 2106, 2126]);
  });
});

describe("ProjectionChart", () => {
  it("draws one dashed path per scenario and a single solid actual path", () => {
    const { container } = renderChart();
    for (const key of ["conservative", "base", "optimistic"]) {
      const paths = container.querySelectorAll(`path[data-scenario="${key}"]`);
      expect(paths).toHaveLength(1);
      expect(paths[0].getAttribute("stroke-dasharray")).toBeTruthy();
    }
    const actual = container.querySelectorAll('path[data-series="actual"]');
    expect(actual).toHaveLength(1);
    expect(actual[0].getAttribute("stroke-dasharray")).toBeNull();
  });

  it("labels the last tick start + 100, with the age beneath it", () => {
    const { container } = renderChart();
    const ticks = [...container.querySelectorAll("[data-tick-year]")];
    const last = ticks[ticks.length - 1];
    expect(last.getAttribute("data-tick-year")).toBe("2126");
    expect(last.textContent).toContain("2126");
    expect(last.textContent).toContain("140"); // 40 + 100
  });

  it("marks today and the retirement year with vertical lines", () => {
    const { container } = renderChart();
    expect(container.querySelectorAll('line[data-marker="today"]')).toHaveLength(1);
    const retire = container.querySelector('line[data-marker="retirement"]');
    expect(retire).not.toBeNull();
    expect(retire?.getAttribute("data-year")).toBe("2051");
  });

  it("omits the retirement line when retirement falls past the horizon", () => {
    const { container } = renderChart({ retirementIndex: 101 });
    expect(container.querySelector('line[data-marker="retirement"]')).toBeNull();
  });

  it("puts a run-out marker only on scenarios that run out", () => {
    const { container } = renderChart({ runs: makeRuns({ Conservative: 40 }) });
    const markers = container.querySelectorAll('[data-runs-out="true"]');
    expect(markers).toHaveLength(1);
    expect(markers[0].getAttribute("data-marker-scenario")).toBe("conservative");
    expect(markers[0].getAttribute("data-year")).toBe("2066");
  });

  it("has no run-out marker when nothing runs out", () => {
    const { container } = renderChart();
    expect(container.querySelectorAll('[data-runs-out="true"]')).toHaveLength(0);
  });

  it("renders the scenarios with an empty actual series", () => {
    const { container } = renderChart({ actualSeries: [] });
    expect(container.querySelectorAll('path[data-series="actual"]')).toHaveLength(0);
    expect(container.querySelectorAll("path[data-scenario]")).toHaveLength(3);
  });

  it("starts the axis at the first actual point, so history sits left of today", () => {
    const { container } = renderChart();
    const actual = container.querySelector('path[data-series="actual"]')!.getAttribute("d")!;
    const today = Number(container.querySelector('line[data-marker="today"]')!.getAttribute("x1"));
    const firstX = Number(actual.slice(1).split(",")[0]);
    expect(firstX).toBeLessThan(today);
  });

  it("extends the history to today when the series ends months before asOf", () => {
    // The last balance event is older than today; without a closing point the
    // solid line would stop short and the dashed ones start somewhere else.
    const { container } = renderChart({ asOf: "2026-07-02" });
    const actualD = container.querySelector('path[data-series="actual"]')!.getAttribute("d")!;
    const baseD = container.querySelector('path[data-scenario="base"]')!.getAttribute("d")!;
    const lastActual = actualD.split(" ").pop()!.slice(1).split(",");
    const firstBase = baseD.split(" ")[0].slice(1).split(",");
    expect(lastActual[0]).toBe(firstBase[0]);
    // Net worth today is index 0's, not the stale last event's value.
    expect(lastActual[1]).toBe(firstBase[1]);
  });

  it("stacks the Retirement label under Today when the two lines are close", () => {
    const labelY = (container: HTMLElement, text: string) =>
      [...container.querySelectorAll("text")].find((t) => t.textContent === text)!.getAttribute("y");
    const near = renderChart({ retirementIndex: 3 });
    expect(Number(labelY(near.container, "Retirement"))).toBe(Number(labelY(near.container, "Today")) + 12);
    near.unmount();
    const far = renderChart({ retirementIndex: 25 });
    expect(labelY(far.container, "Retirement")).toBe(labelY(far.container, "Today"));
  });

  it("joins the history to index 0 when the series ends on asOf", () => {
    const actualSeries = [...ACTUAL.slice(0, 2), { date: "2026-07-02", value: 100_000 }];
    const { container } = renderChart({ actualSeries, asOf: "2026-07-02" });
    const actualD = container.querySelector('path[data-series="actual"]')!.getAttribute("d")!;
    const baseD = container.querySelector('path[data-scenario="base"]')!.getAttribute("d")!;
    const lastActualX = actualD.split(" ").pop()!.slice(1).split(",")[0];
    const firstBaseX = baseD.split(" ")[0].slice(1).split(",")[0];
    expect(lastActualX).toBe(firstBaseX);
    const today = container.querySelector('line[data-marker="today"]')!.getAttribute("x1");
    expect(Number(today)).toBeCloseTo(Number(firstBaseX), 2);
  });

  it("keeps zero on the y axis even when every value is positive", () => {
    const { container } = renderChart();
    const zero = container.querySelector("line[data-zero-line]");
    expect(zero).not.toBeNull();
  });

  it("names each line in a legend", () => {
    renderChart();
    for (const name of ["Actual", "Conservative", "Base", "Optimistic"]) {
      expect(screen.getByText(name)).toBeInTheDocument();
    }
  });
});
