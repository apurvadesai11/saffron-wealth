import { formatUsd } from "@/lib/money";
import type { ProjectionLevers, ProjectionRun } from "@/lib/types";
import { PROJECTION_YEARS, scenarioRealReturn, type ProjectionScenario } from "@/lib/projection-levers";
import { formatRatePct } from "./ProjectionAssumptions";

interface Props {
  runs: Record<ProjectionScenario, ProjectionRun>;
  levers: ProjectionLevers;
  startYear: number;
  // Today's age, floored when printed as the FIRE page floors it.
  age: number;
  // Index of the first year with no earned income (see retirementIndex).
  retirementIndex: number;
}

const SCENARIOS: ProjectionScenario[] = ["Conservative", "Base", "Optimistic"];

const headerClass = "py-2 pr-4 text-left font-medium text-fg-muted";
const cellClass = "py-2 pr-4 tabular-nums";

const whole = (value: number) => formatUsd(value, { wholeDollars: true });

// One row per scenario: the few numbers the chart's three lines come down to.
export default function ProjectionScenarioTable({ runs, levers, startYear, age, retirementIndex }: Props) {
  const lastYear = startYear + PROJECTION_YEARS;

  return (
    <table className="w-full text-sm text-fg">
      <thead>
        <tr className="border-b border-line">
          <th scope="col" className={headerClass}>
            Scenario
          </th>
          <th scope="col" className={headerClass}>
            Real return
          </th>
          <th scope="col" className={headerClass}>
            Net worth at retirement
          </th>
          <th scope="col" className={headerClass}>
            Peak
          </th>
          <th scope="col" className={headerClass}>
            Runs out
          </th>
          <th scope="col" className={headerClass}>
            {`Net worth in ${lastYear}`}
          </th>
        </tr>
      </thead>
      <tbody>
        {SCENARIOS.map((scenario) => {
          const run = runs[scenario];
          const { runsOutAtIndex, peak } = run;
          return (
            <tr key={scenario} data-scenario={scenario} className="border-b border-line-subtle last:border-b-0">
              <td className={`${cellClass} font-medium`}>{scenario}</td>
              <td className={cellClass}>{formatRatePct(scenarioRealReturn(levers, scenario) * 100)}</td>
              <td className={cellClass}>{whole(run.points[retirementIndex].netWorth)}</td>
              <td className={cellClass}>{`${whole(peak.netWorth)} (${startYear + peak.index})`}</td>
              <td className={cellClass}>
                {runsOutAtIndex === null
                  ? `Lasts past ${lastYear}`
                  : `${startYear + runsOutAtIndex} (age ${Math.floor(age + runsOutAtIndex)})`}
              </td>
              <td className={cellClass}>{whole(run.points[PROJECTION_YEARS].netWorth)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
