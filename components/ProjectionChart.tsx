"use client";

import { useEffect, useRef, useState } from "react";
import type { NetWorthPoint } from "@/lib/net-worth-history";
import { PROJECTION_YEARS, type ProjectionScenario } from "@/lib/projection-levers";
import type { ProjectionRun } from "@/lib/types";
import {
  DEFAULT_WIDTH,
  buildPathD,
  compactCurrencyFormatter,
  computeYDomain,
  currencyFormatter,
  makeYScale,
} from "./NetWorthChart";
import { niceTicks } from "./FireChart";

// Hand-rolled SVG, same approach as NetWorthChart and FireChart: geometry in
// pure exported helpers (happy-dom has no layout), read-only (the year table
// beside it is the exact view, so there is no hover explorer), and an
// aria-label for anyone who can't see the picture.

const HEIGHT = 300;
// Two-line x labels (year, then age) need more bottom room than FireChart's one.
const MARGIN = { top: 20, right: 16, bottom: 44, left: 64 };

const Y_TICK_TARGET = 4;
// Twenty years keeps six labels across a 100-year axis, so the two-line labels
// don't collide on a narrow card.
const TICK_STEP_YEARS = 20;
// Width of the "Retirement" label at 10px, with a little slack.
const RETIREMENT_LABEL_ROOM = 64;
// Closer than this and the "Today" label (about 30px wide) runs into the
// Retirement one, so the second drops a line.
const LABEL_STACK_DISTANCE = 40;

// Scenarios in legend order, each with every class spelled out in full
// (Tailwind purges anything assembled at runtime). Conservative reads as a
// caution, Optimistic as a good outcome, Base as the app's own line colour.
const SCENARIOS: {
  name: ProjectionScenario;
  key: "conservative" | "base" | "optimistic";
  stroke: string;
  swatch: string;
}[] = [
  { name: "Conservative", key: "conservative", stroke: "stroke-warning", swatch: "border-warning" },
  { name: "Base", key: "base", stroke: "stroke-accent", swatch: "border-accent" },
  { name: "Optimistic", key: "optimistic", stroke: "stroke-success", swatch: "border-success" },
];

// ---------------------------------------------------------------------------
// Pure geometry
// ---------------------------------------------------------------------------

const DAYS_BEFORE_MONTH = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// "YYYY-MM-DD" as year + share of the year elapsed. Built from the string's
// own fields rather than a Date: new Date("YYYY-MM-DD") is UTC midnight and
// would move the day (and so the x position) in a negative-offset timezone.
export function yearFraction(dateStr: string): number {
  const [year, month, day] = dateStr.split("-").map(Number);
  const leapDay = month > 2 && isLeapYear(year) ? 1 : 0;
  const dayOfYear = DAYS_BEFORE_MONTH[month - 1] + leapDay + (day - 1);
  return year + dayOfYear / (isLeapYear(year) ? 366 : 365);
}

// Years to label: every TICK_STEP_YEARS from startYear forward to
// startYear + PROJECTION_YEARS (so the last label is always the horizon), plus
// the earlier ones the history reaches back to.
export function axisYearTicks(startYear: number, axisStart: number): number[] {
  const ticks: number[] = [];
  for (let year = startYear; year >= axisStart; year -= TICK_STEP_YEARS) ticks.unshift(year);
  for (let year = startYear + TICK_STEP_YEARS; year <= startYear + PROJECTION_YEARS; year += TICK_STEP_YEARS) {
    ticks.push(year);
  }
  return ticks;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  runs: Record<ProjectionScenario, ProjectionRun>;
  // Net worth history leading up to today; may be empty.
  actualSeries: NetWorthPoint[];
  // The calendar year of projection index 0; where the year labels start.
  startYear: number;
  // Today, "YYYY-MM-DD". Index k is plotted at yearFraction(asOf) + k, so the
  // history (which ends on today) and index 0 meet instead of overlapping.
  asOf: string;
  // Current age, shown beneath each year label.
  age: number;
  // First year index with no earned income.
  retirementIndex: number;
}

export default function ProjectionChart({ runs, actualSeries, startYear, asOf, age, retirementIndex }: Props) {
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const containerRef = useRef<HTMLDivElement>(null);

  // Same guard as NetWorthChart: happy-dom has no ResizeObserver worth
  // trusting, so the chart is fully usable at DEFAULT_WIDTH without it.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const left = MARGIN.left;
  const right = left + Math.max(width - MARGIN.left - MARGIN.right, 1);
  const top = MARGIN.top;
  const bottom = HEIGHT - MARGIN.bottom;

  const actualTimes = actualSeries.map((p) => yearFraction(p.date));
  // The axis starts at the first actual point, or at today when there is no
  // history; `min` also covers a series that somehow starts after today.
  const todayYear = yearFraction(asOf);
  const firstYear = Math.min(todayYear, ...actualTimes);
  const lastYear = todayYear + PROJECTION_YEARS;
  const xScale = (year: number) => left + ((year - firstYear) / (lastYear - firstYear)) * (right - left);

  // Zero is in the domain on purpose: a scenario that runs out of money has to
  // be visibly heading for the floor, not clipped above it. Linear, so equal
  // dollar gaps are equal heights (a log axis can't show a negative or zero).
  const values = [
    0,
    ...actualSeries.map((p) => p.value),
    ...SCENARIOS.flatMap(({ name }) => runs[name].points.map((p) => p.netWorth)),
  ];
  const domain = computeYDomain(values);
  const yScale = makeYScale(domain, top, bottom);
  const yTicks = niceTicks(domain, Y_TICK_TARGET);

  const actualPoints = actualSeries.map((p, i) => ({ x: xScale(actualTimes[i]), y: yScale(p.value) }));
  // The history ends at the last balance event, which can be months before
  // today. Close the gap with today's net worth (every scenario shares index
  // 0), so the solid line runs into where the dashed ones begin.
  if (actualSeries.length > 0 && actualTimes[actualTimes.length - 1] < todayYear) {
    actualPoints.push({ x: xScale(todayYear), y: yScale(runs.Base.points[0].netWorth) });
  }
  const actualD = buildPathD(actualPoints);
  const xTicks = axisYearTicks(startYear, firstYear);

  const todayX = xScale(todayYear);
  const retirementYear = startYear + retirementIndex;
  const retirementX = xScale(todayYear + retirementIndex);
  const showRetirement = retirementIndex >= 0 && retirementIndex <= PROJECTION_YEARS;
  // A label that starts at a line near the right edge would run off the SVG.
  const retirementNearEdge = retirementX > right - RETIREMENT_LABEL_ROOM;
  const labelsOverlap = retirementX - todayX < LABEL_STACK_DISTANCE;

  const base = runs.Base.points;
  const summary =
    `Net worth projection to ${startYear + PROJECTION_YEARS}. ` +
    `Base case reaches ${currencyFormatter.format(base[base.length - 1].netWorth)} by age ${age + PROJECTION_YEARS}. ` +
    SCENARIOS.map(({ name }) => {
      const out = runs[name].runsOutAtIndex;
      return out === null ? `${name} never runs out.` : `${name} runs out at age ${age + out}.`;
    }).join(" ");

  return (
    <div ref={containerRef} className="w-full">
      <svg width={width} height={HEIGHT} role="img" aria-label={summary}>
        {yTicks.map((tick) => (
          <g key={tick}>
            <line x1={left} x2={right} y1={yScale(tick)} y2={yScale(tick)} className="stroke-line" strokeWidth={1} />
            <text x={left - 8} y={yScale(tick) + 3} textAnchor="end" className="fill-fg-faint text-[10px]">
              {compactCurrencyFormatter.format(tick)}
            </text>
          </g>
        ))}

        {/* Drawn over the grid, only when the data actually goes below it. */}
        {domain[0] < 0 && (
          <line
            data-zero-line
            x1={left}
            x2={right}
            y1={yScale(0)}
            y2={yScale(0)}
            className="stroke-line-strong"
            strokeWidth={1}
          />
        )}

        {xTicks.map((year) => {
          const yearAge = age + (year - startYear);
          return (
            <text
              key={year}
              data-tick-year={year}
              x={xScale(year)}
              y={bottom + 14}
              textAnchor="middle"
              className="fill-fg-faint text-[10px]"
            >
              <tspan x={xScale(year)}>{year}</tspan>
              {yearAge >= 0 && (
                <tspan x={xScale(year)} dy={12}>
                  Age {yearAge}
                </tspan>
              )}
            </text>
          );
        })}

        <line
          data-marker="today"
          x1={todayX}
          x2={todayX}
          y1={top}
          y2={bottom}
          className="stroke-line-strong"
          strokeWidth={1}
        />
        <text x={todayX + 4} y={top - 6} textAnchor="start" className="fill-fg-muted text-[10px]">
          Today
        </text>

        {showRetirement && (
          <>
            <line
              data-marker="retirement"
              data-year={retirementYear}
              x1={retirementX}
              x2={retirementX}
              y1={top}
              y2={bottom}
              className="stroke-line-strong"
              strokeWidth={1}
              strokeDasharray="2 3"
            />
            {/* Stacked below "Today" when retirement is today or a few years
                out, so the two labels don't print over each other. */}
            <text
              x={retirementX + (retirementNearEdge ? -4 : 4)}
              y={top - 6 + (labelsOverlap ? 12 : 0)}
              textAnchor={retirementNearEdge ? "end" : "start"}
              className="fill-fg-muted text-[10px]"
            >
              Retirement
            </text>
          </>
        )}

        {actualD !== "" && (
          <path data-series="actual" d={actualD} fill="none" className="stroke-fg-secondary" strokeWidth={2} />
        )}

        {SCENARIOS.map(({ name, key, stroke }) => {
          const run = runs[name];
          const d = buildPathD(run.points.map((p) => ({ x: xScale(todayYear + p.index), y: yScale(p.netWorth) })));
          return d === "" ? null : (
            <path
              key={key}
              data-scenario={key}
              d={d}
              fill="none"
              className={stroke}
              strokeWidth={2}
              strokeDasharray="6 4"
            />
          );
        })}

        {SCENARIOS.map(({ name, key }) => {
          const run = runs[name];
          const out = run.runsOutAtIndex === null ? undefined : run.points[run.runsOutAtIndex];
          return out === undefined ? null : (
            <circle
              key={key}
              data-runs-out="true"
              data-marker-scenario={key}
              data-year={startYear + out.index}
              cx={xScale(todayYear + out.index)}
              cy={yScale(out.netWorth)}
              r={4}
              className="fill-danger stroke-surface"
              strokeWidth={1.5}
            />
          );
        })}
      </svg>

      {/* The dashed lines are only told apart by colour, so name them. */}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-fg-muted">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-0.5 w-4 bg-fg-secondary" />
          Actual
        </li>
        {SCENARIOS.map(({ name, key, swatch }) => (
          <li key={key} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`inline-block w-4 border-t-2 border-dashed ${swatch}`} />
            {name}
          </li>
        ))}
      </ul>
    </div>
  );
}
