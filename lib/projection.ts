// Year-by-year net worth in real dollars. Pure — no React, no DB, and no idea
// what a lever, a percent or an account is: lib/projection-levers.ts turns the
// page's state into a ProjectionRunInput, and this only compounds it.
//
// Everything is a fraction (0.05, not 5) and every dollar is real (today's).
// The step is FIRE's mid-year convention, so a projection and the FIRE page
// agree about the same working year (docs/decisions/0015, point 4). Nothing is
// rounded in the loop, as in lib/fire-simulation.ts; display rounds.

import type { ProjectionPoint, ProjectionRun, ProjectionRunInput } from "./types";

export function runProjection(input: ProjectionRunInput): ProjectionRun {
  const {
    startInvestable,
    realReturn,
    workingContribution,
    retiredContribution,
    retirementIndex,
    properties,
    otherNonInvestable,
    years,
  } = input;

  const growth = 1 + realReturn;
  // The contribution arrives through the year, so it earns half a year's return.
  const midYearGrowth = Math.sqrt(growth);

  const points: ProjectionPoint[] = [];
  let investable = startInvestable;
  let runsOutAtIndex: number | null = null;

  for (let k = 0; k <= years; k++) {
    if (k > 0) {
      // Year k-1 -> k is a working year until the retirement index.
      const contribution = k - 1 < retirementIndex ? workingContribution : retiredContribution;
      const next = investable * growth + contribution * midYearGrowth;
      if (next < 0 && contribution < 0) {
        // Spending outran the money. The floor is a signal, not a loan: the
        // balance restarts from zero and only new positive money rebuilds it.
        // Only a year that spends more than it earns can trigger it: a negative
        // start (card debt above cash and investments) with money still coming
        // in is debt being paid down, so it carries below zero instead of
        // being reported as a run-out (decision 0018).
        if (runsOutAtIndex === null) runsOutAtIndex = k;
        investable = 0;
      } else {
        investable = next;
      }
    }

    const realEstate = properties.reduce((sum, p) => sum + p.value * (1 + p.realAppreciation) ** k, 0);
    points.push({
      index: k,
      investable,
      realEstate,
      otherNonInvestable,
      netWorth: investable + realEstate + otherNonInvestable,
    });
  }

  // Strictly greater, so the earliest point wins a tie.
  const peak = points.reduce((best, p) => (p.netWorth > best.netWorth ? p : best), points[0]);
  return { points, runsOutAtIndex, peak };
}
