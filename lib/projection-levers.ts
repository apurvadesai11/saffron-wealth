// The net worth projection page's levers, and the one place their percents
// (5 means 5%) become the fractions lib/projection.ts takes (0.05). As in
// lib/fire-levers.ts, keeping the conversion here means no other file has to
// remember which unit it holds. Pure — no React, no DB.
//
// The working-year contribution is FIRE's arithmetic (yearlyContribution), not
// a copy of it, so the two pages cannot disagree about the same year.

import { defaultLevers, stretchToInclude, yearlyContribution, type LeverRange } from "./fire-levers";
import { runProjection } from "./projection";
import type { ProjectionInputs, ProjectionLevers, ProjectionRun, ProjectionRunInput } from "./types";

// Levers once the tax rate is known; mirrors ReadyLevers on the FIRE page.
export type ReadyProjectionLevers = ProjectionLevers & { effectiveTaxRatePct: number };

export function hasProjectionTaxRate(levers: ProjectionLevers): levers is ReadyProjectionLevers {
  return levers.effectiveTaxRatePct !== null;
}

// Conservative and Optimistic sit this many points either side of the Base
// real return. A fixed spread: the page shows a range, not a forecast.
export const SCENARIO_SPREAD_PCT = 2;

export type ProjectionScenario = "Conservative" | "Base" | "Optimistic";

// Long enough to show a plan that outlives a 30-year-old, short enough to keep
// the chart's right edge meaningful.
export const PROJECTION_YEARS = 100;

/**
 * Starting levers. The tax rate starts where FIRE's does, including 0 (not
 * null) for a profile with no income, so the page is not held behind a prompt
 * for a number that multiplies nothing.
 */
export function defaultProjectionLevers(inputs: ProjectionInputs): ProjectionLevers {
  const fire = inputs.fire;
  return {
    realReturnPct: fire.profileRealReturnPct,
    annualSpending: fire.spending.annualSpending,
    effectiveTaxRatePct: defaultLevers(fire).effectiveTaxRatePct,
    targetRetirementAge: fire.targetRetirementAge,
  };
}

/** Whole working years left: a part year still has paychecks in it. Never negative. */
export function retirementIndex(age: number, targetRetirementAge: number): number {
  return Math.max(0, Math.ceil(targetRetirementAge - age));
}

const ROUNDING_TOLERANCE = 1e-9;

/** The real return, as a fraction, for one scenario. */
export function scenarioRealReturn(levers: ProjectionLevers, scenario: ProjectionScenario): number {
  const offset = scenario === "Conservative" ? -SCENARIO_SPREAD_PCT : scenario === "Optimistic" ? SCENARIO_SPREAD_PCT : 0;
  return (levers.realReturnPct + offset) / 100;
}

/**
 * A property's nominal appreciation (percent as stored) as a real fraction:
 * (1 + nominal) / (1 + inflation) − 1. An unset rate is 0 real, so a property
 * with no rate is held flat in today's dollars rather than guessed at.
 */
export function realAppreciation(nominalPct: number | null, inflationPct: number): number {
  if (nominalPct === null) return 0;
  return (1 + nominalPct / 100) / (1 + inflationPct / 100) - 1;
}

/**
 * What goes into the portfolio each year once the paychecks stop: counted rent
 * after tax, minus spending. The employer match stops with the salary.
 */
export function retiredContribution(inputs: ProjectionInputs, levers: ReadyProjectionLevers): number {
  return yearlyContribution({
    grossIncome: inputs.rentalIncome,
    taxRatePct: levers.effectiveTaxRatePct,
    spending: levers.annualSpending,
    employerMatch: 0,
  });
}

/** One run per scenario, differing only in the real return. */
export function runScenarios(
  inputs: ProjectionInputs,
  levers: ReadyProjectionLevers,
): Record<ProjectionScenario, ProjectionRun> {
  const { fire } = inputs;
  // fire.grossIncome already includes counted rent, so the working year is
  // exactly the FIRE page's.
  const workingContribution = yearlyContribution({
    grossIncome: fire.grossIncome,
    taxRatePct: levers.effectiveTaxRatePct,
    spending: levers.annualSpending,
    employerMatch: fire.employerMatch,
  });
  const retired = retiredContribution(inputs, levers);
  const properties = inputs.properties.map((p) => ({
    value: p.value,
    realAppreciation: realAppreciation(p.appreciationRatePct, fire.profileInflationPct),
  }));

  const run = (scenario: ProjectionScenario): ProjectionRun => {
    const input: ProjectionRunInput = {
      startInvestable: fire.portfolio.total,
      realReturn: scenarioRealReturn(levers, scenario),
      workingContribution,
      retiredContribution: retired,
      retirementIndex: retirementIndex(fire.age, levers.targetRetirementAge),
      properties,
      otherNonInvestable: inputs.otherNonInvestable,
      years: PROJECTION_YEARS,
    };
    return runProjection(input);
  };
  return { Conservative: run("Conservative"), Base: run("Base"), Optimistic: run("Optimistic") };
}

/**
 * Slider bounds. Each keeps its fixed range unless a value falls outside it,
 * and then the range stretches to hold the value (see leverRanges in
 * lib/fire-levers.ts for why). Pass the initial `defaults` and the live levers
 * as `current`.
 *
 * FIRE has no dollar spending slider, so spending's range is ours: up to twice
 * the baseline, rounded up to the next $1,000.
 */
export function projectionLeverRanges(
  inputs: ProjectionInputs,
  defaults: ProjectionLevers,
  current: ProjectionLevers = defaults,
): Record<keyof ProjectionLevers, LeverRange> {
  const spendingMax = Math.max(1_000, Math.ceil((2 * inputs.fire.spending.annualSpending) / 1_000 - ROUNDING_TOLERANCE) * 1_000);
  const base: Record<keyof ProjectionLevers, LeverRange> = {
    realReturnPct: { min: -2, max: 10, step: 0.1 },
    annualSpending: { min: 0, max: spendingMax, step: 100 },
    effectiveTaxRatePct: { min: 0, max: 60, step: 0.5 },
    targetRetirementAge: { min: inputs.fire.age, max: 80, step: 1 },
  };
  const stretch = (key: keyof ProjectionLevers) => stretchToInclude(base[key], [defaults[key], current[key]]);
  return {
    realReturnPct: stretch("realReturnPct"),
    annualSpending: stretch("annualSpending"),
    effectiveTaxRatePct: stretch("effectiveTaxRatePct"),
    targetRetirementAge: stretch("targetRetirementAge"),
  };
}
