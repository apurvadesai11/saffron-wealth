import { describe, it, expect } from "vitest";
import { runProjection } from "./projection";
import type { ProjectionRunInput } from "./types";

function input(overrides: Partial<ProjectionRunInput> = {}): ProjectionRunInput {
  return {
    startInvestable: 300_000,
    realReturn: 0.05,
    workingContribution: 69_000,
    retiredContribution: -48_000,
    retirementIndex: 10,
    properties: [],
    otherNonInvestable: 0,
    years: 100,
    ...overrides,
  };
}

describe("runProjection", () => {
  it("index 0 is today", () => {
    const run = runProjection(
      input({
        startInvestable: 250_000,
        properties: [{ value: 400_000, realAppreciation: 0.03 }],
        otherNonInvestable: -120_000,
      }),
    );
    expect(run.points[0]).toEqual({
      index: 0,
      investable: 250_000,
      realEstate: 400_000,
      otherNonInvestable: -120_000,
      netWorth: 530_000,
    });
  });

  it("returns years + 1 points", () => {
    expect(runProjection(input()).points).toHaveLength(101);
    expect(runProjection(input({ years: 5 })).points).toHaveLength(6);
    expect(runProjection(input({ years: 5 })).points[5].index).toBe(5);
  });

  it("compounds a working year with a mid-year contribution", () => {
    const run = runProjection(input());
    expect(run.points[1].investable).toBeCloseTo(300_000 * 1.05 + 69_000 * Math.sqrt(1.05), 6);
  });

  it("switches to the retired contribution at the retirement index", () => {
    const run = runProjection(
      input({ startInvestable: 100_000, realReturn: 0, workingContribution: 10_000, retiredContribution: -5_000, retirementIndex: 2 }),
    );
    expect(run.points[1].investable).toBeCloseTo(110_000, 6);
    expect(run.points[2].investable).toBeCloseTo(120_000, 6);
    expect(run.points[3].investable).toBeCloseTo(115_000, 6);
    expect(run.points[4].investable).toBeCloseTo(110_000, 6);
  });

  it("runs out at zero", () => {
    const run = runProjection(
      input({ startInvestable: 100_000, realReturn: 0, retirementIndex: 0, retiredContribution: -48_000 }),
    );
    expect(run.points[1].investable).toBeCloseTo(52_000, 6);
    expect(run.points[2].investable).toBeCloseTo(4_000, 6);
    expect(run.points[3].investable).toBe(0);
    expect(run.runsOutAtIndex).toBe(3);
  });

  it("does not report a run-out when the balance is never floored", () => {
    const run = runProjection(
      input({ startInvestable: 96_000, realReturn: 0, retirementIndex: 0, retiredContribution: -48_000, years: 2 }),
    );
    expect(run.points[2].investable).toBe(0);
    expect(run.runsOutAtIndex).toBeNull();
  });

  it("rental income above spending grows the portfolio in retirement", () => {
    const run = runProjection(
      input({ startInvestable: 500_000, realReturn: 0.03, retirementIndex: 0, retiredContribution: 12_000, years: 10 }),
    );
    expect(run.points[1].investable).toBeCloseTo(500_000 * 1.03 + 12_000 * Math.sqrt(1.03), 6);
    for (let k = 1; k <= 10; k++) {
      expect(run.points[k].investable).toBeGreaterThan(run.points[k - 1].investable);
    }
    expect(run.runsOutAtIndex).toBeNull();
  });

  it("a floored balance grows again only from new money", () => {
    // A negative working year floors the balance; retirement income then brings new money.
    const run = runProjection(
      input({
        startInvestable: 10_000,
        realReturn: 0.05,
        workingContribution: -30_000,
        retiredContribution: 20_000,
        retirementIndex: 2,
        years: 4,
      }),
    );
    expect(run.points[1].investable).toBe(0);
    expect(run.points[2].investable).toBe(0);
    // No return on the floored balance: only the new contribution, mid-year.
    expect(run.points[3].investable).toBeCloseTo(20_000 * Math.sqrt(1.05), 6);
    expect(run.runsOutAtIndex).toBe(1);
  });

  it("negative contributions before retirement can run out early", () => {
    const run = runProjection(
      input({ startInvestable: 20_000, realReturn: 0, workingContribution: -15_000, retirementIndex: 10, years: 5 }),
    );
    expect(run.points[1].investable).toBeCloseTo(5_000, 6);
    expect(run.points[2].investable).toBe(0);
    expect(run.runsOutAtIndex).toBe(2);
  });

  it("a negative start paid down by a positive contribution never runs out", () => {
    // Card debt larger than cash and investments: the start is below zero, but
    // new money is arriving, so this is debt being paid down, not a run-out.
    const run = runProjection(
      input({ startInvestable: -10_000, realReturn: 0.05, workingContribution: 5_000, retirementIndex: 50, years: 6 }),
    );
    expect(run.points[1].investable).toBeCloseTo(-10_000 * 1.05 + 5_000 * Math.sqrt(1.05), 6);
    expect(run.points[1].investable).toBeLessThan(0);
    expect(run.runsOutAtIndex).toBeNull();
    expect(run.points.some((p) => p.investable > 0)).toBe(true);
  });

  it("a negative start with a negative contribution runs out at index 1", () => {
    const run = runProjection(
      input({ startInvestable: -10_000, realReturn: 0.05, workingContribution: -5_000, retirementIndex: 50, years: 3 }),
    );
    expect(run.points[1].investable).toBe(0);
    expect(run.runsOutAtIndex).toBe(1);
  });

  it("starts drawing down immediately at or past the retirement age", () => {
    const run = runProjection(
      input({ startInvestable: 1_000_000, realReturn: 0, workingContribution: 99_000, retirementIndex: 0, retiredContribution: -40_000, years: 3 }),
    );
    expect(run.points[1].investable).toBeCloseTo(960_000, 6);
  });

  it("each property compounds at its own real rate", () => {
    const run = runProjection(
      input({
        properties: [
          { value: 400_000, realAppreciation: 0.01 },
          { value: 300_000, realAppreciation: -0.005 },
        ],
      }),
    );
    expect(run.points[10].realEstate).toBeCloseTo(400_000 * 1.01 ** 10 + 300_000 * 0.995 ** 10, 6);
  });

  it("holds other non-investable flat and sums net worth", () => {
    const run = runProjection(
      input({ properties: [{ value: 200_000, realAppreciation: 0.02 }], otherNonInvestable: -90_000 }),
    );
    const p = run.points[7];
    expect(p.otherNonInvestable).toBe(-90_000);
    expect(p.netWorth).toBeCloseTo(p.investable + p.realEstate + p.otherNonInvestable, 6);
  });

  it("handles a negative real return", () => {
    const run = runProjection(input({ realReturn: -0.02, retirementIndex: 0, retiredContribution: -5_000, years: 20 }));
    expect(run.points[1].investable).toBeCloseTo(300_000 * 0.98 - 5_000 * Math.sqrt(0.98), 6);
    for (const p of run.points) {
      expect(Number.isFinite(p.investable)).toBe(true);
      expect(Number.isFinite(p.netWorth)).toBe(true);
    }
  });

  it("reports the highest net worth as the peak, the earliest on a tie", () => {
    const run = runProjection(
      input({ startInvestable: 100_000, realReturn: 0, workingContribution: 10_000, retiredContribution: -10_000, retirementIndex: 3, years: 6 }),
    );
    // 100k, 110k, 120k, 130k, 120k, 110k, 100k
    expect(run.peak.index).toBe(3);
    expect(run.peak.netWorth).toBeCloseTo(130_000, 6);

    const flat = runProjection(input({ startInvestable: 5_000, realReturn: 0, workingContribution: 0, retiredContribution: 0, years: 3 }));
    expect(flat.peak.index).toBe(0);
  });
});
