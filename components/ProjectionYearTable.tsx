import { formatUsd } from "@/lib/money";
import type { ProjectionRun } from "@/lib/types";
import type { ProjectionScenario } from "@/lib/projection-levers";

interface Props {
  runs: Record<ProjectionScenario, ProjectionRun>;
  startYear: number;
  // Today's age; row k is `age + k`, floored as the FIRE page floors it.
  age: number;
  // Index of the first year with no earned income (see retirementIndex).
  retirementIndex: number;
}

const SCENARIOS: ProjectionScenario[] = ["Conservative", "Base", "Optimistic"];

// The sticky header needs a background of its own, or the rows scroll
// visibly through it.
const headerClass = "bg-surface py-2 pr-4 text-left font-medium text-fg-muted";
const cellClass = "py-1.5 pr-4 tabular-nums";

const RAN_OUT_HINT = "The investable portfolio has run out; property and loans remain.";

// Every year of every scenario, so the chart's lines can be read as numbers.
// A scenario whose portfolio is spent keeps its net worth (property and loans
// are still there); the cell is marked so it doesn't read as a healthy one.
export default function ProjectionYearTable({ runs, startYear, age, retirementIndex }: Props) {
  const rowCount = runs.Base.points.length;

  return (
    <div className="max-h-96 overflow-y-auto">
      <table className="w-full text-sm text-fg">
        <thead className="sticky top-0 z-10">
          <tr className="border-b border-line">
            <th scope="col" className={headerClass}>
              Year
            </th>
            <th scope="col" className={headerClass}>
              Age
            </th>
            {SCENARIOS.map((scenario) => (
              <th key={scenario} scope="col" className={headerClass}>
                {scenario}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rowCount }, (_, index) => {
            const year = startYear + index;
            const isRetirement = index === retirementIndex;
            return (
              <tr
                key={year}
                data-year={year}
                data-retirement-year={isRetirement ? "true" : undefined}
                className={`border-b border-line-subtle last:border-b-0 ${isRetirement ? "bg-surface-muted font-medium" : ""}`}
              >
                <td className={cellClass}>
                  {year}
                  {isRetirement && <span className="ml-2 text-xs font-medium text-accent">Retirement</span>}
                </td>
                <td className={cellClass}>{Math.floor(age + index)}</td>
                {SCENARIOS.map((scenario) => {
                  const point = runs[scenario].points[index];
                  // Floored, not merely zero: a zero starting portfolio that is
                  // being built up has not run out.
                  const { runsOutAtIndex } = runs[scenario];
                  const ranOut = runsOutAtIndex !== null && index >= runsOutAtIndex && point.investable === 0;
                  return (
                    <td
                      key={scenario}
                      data-ran-out={ranOut ? "true" : undefined}
                      title={ranOut ? RAN_OUT_HINT : undefined}
                      className={`${cellClass} ${ranOut ? "text-danger" : ""}`}
                    >
                      {formatUsd(point.netWorth, { wholeDollars: true })}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
