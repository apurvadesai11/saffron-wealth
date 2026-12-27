"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import type { ProjectionInputs, ProjectionLevers, ProjectionPageState } from "@/lib/types";
import { hasIncome } from "@/lib/fire-levers";
import { formatUsd } from "@/lib/money";
import {
  PROJECTION_YEARS,
  defaultProjectionLevers,
  hasProjectionTaxRate,
  projectionLeverRanges,
  retirementIndex,
  runScenarios,
  type ReadyProjectionLevers,
} from "@/lib/projection-levers";
import FireLeverSlider from "./FireLeverSlider";
import ProjectionAssumptions, { formatRatePct } from "./ProjectionAssumptions";
import ProjectionChart from "./ProjectionChart";
import ProjectionScenarioTable from "./ProjectionScenarioTable";
import ProjectionYearTable from "./ProjectionYearTable";
import TaxRatePrompt from "./TaxRatePrompt";

const cardClass = "bg-surface rounded-2xl shadow-sm p-6";

function EmptyState({ href, children }: { href: string; children: ReactNode }) {
  return (
    <div className={`${cardClass} text-center`}>
      <Link href={href} className="text-sm font-medium text-accent hover:underline">
        {children}
      </Link>
    </div>
  );
}

// A named region, so a figure can be found by what it is (the tables below
// print the same numbers). min-w-0 and break-words keep a long figure inside
// a narrow grid cell.
function HeadlineCard({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="min-w-0 break-words bg-surface rounded-xl p-4 shadow-sm border border-line-subtle"
    >
      <h2 id={id} className="text-sm text-fg-muted mb-1">
        {title}
      </h2>
      {children}
    </section>
  );
}

const headlineValueClass = "text-2xl font-bold text-fg";
const headlineNoteClass = "text-sm text-fg-muted mt-1";

type View = "chart" | "table";

const VIEWS: { key: View; label: string }[] = [
  { key: "chart", label: "Chart" },
  { key: "table", label: "Table" },
];

// "Reset" is disabled when nothing has moved; the tax rate is compared like
// the others (null only before the prompt has been answered).
function leversEqual(a: ProjectionLevers, b: ProjectionLevers): boolean {
  return (
    a.realReturnPct === b.realReturnPct &&
    a.annualSpending === b.annualSpending &&
    a.effectiveTaxRatePct === b.effectiveTaxRatePct &&
    a.targetRetirementAge === b.targetRetirementAge
  );
}

interface ResultsProps {
  inputs: ProjectionInputs;
  levers: ReadyProjectionLevers;
  defaults: ProjectionLevers;
  onChange: (patch: Partial<ProjectionLevers>) => void;
  onReset: () => void;
}

// Everything that needs a tax rate, so the projection runs only once the page
// has one.
function ProjectionResults({ inputs, levers, defaults, onChange, onReset }: ResultsProps) {
  const [view, setView] = useState<View>("chart");
  const { fire, startYear } = inputs;

  // Both views read the same runs; a tab switch reuses them.
  const runs = useMemo(() => runScenarios(inputs, levers), [inputs, levers]);
  const base = runs.Base;

  // The slider's age range keeps this inside the horizon; clamped anyway,
  // because an index past it would read a point that does not exist.
  const retireIndex = Math.min(retirementIndex(fire.age, levers.targetRetirementAge), PROJECTION_YEARS);
  const atRetirement = base.points[retireIndex];
  const lastYear = startYear + PROJECTION_YEARS;
  const runsOut = base.runsOutAtIndex;

  const ranges = projectionLeverRanges(inputs, defaults, levers);
  const income = hasIncome(fire);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <HeadlineCard id="projection-card-today" title="Today's net worth">
          <p className={headlineValueClass}>{formatUsd(base.points[0].netWorth, { wholeDollars: true })}</p>
          <p className={headlineNoteClass}>{startYear}</p>
        </HeadlineCard>

        <HeadlineCard id="projection-card-retirement" title="Net worth at retirement">
          <p className={headlineValueClass}>{formatUsd(atRetirement.netWorth, { wholeDollars: true })}</p>
          <p className={headlineNoteClass}>{`${startYear + retireIndex} (age ${Math.floor(fire.age + retireIndex)})`}</p>
        </HeadlineCard>

        <HeadlineCard id="projection-card-lasts" title="Money lasts">
          <p className={headlineValueClass} data-state={runsOut === null ? "lasts" : "runs-out"}>
            {runsOut === null ? `Past ${lastYear}` : `Runs out in ${startYear + runsOut} (age ${Math.floor(fire.age + runsOut)})`}
          </p>
          <p className={headlineNoteClass}>Base scenario</p>
        </HeadlineCard>

        <HeadlineCard id="projection-card-end" title={`Net worth in ${lastYear}`}>
          <p className={headlineValueClass}>{formatUsd(base.points[PROJECTION_YEARS].netWorth, { wholeDollars: true })}</p>
          <p className={headlineNoteClass}>{`Age ${Math.floor(fire.age + PROJECTION_YEARS)}`}</p>
        </HeadlineCard>
      </div>

      <section aria-labelledby="projection-levers-heading" className={`${cardClass} space-y-5`}>
        <div className="flex items-center justify-between gap-3">
          <h2 id="projection-levers-heading" className="text-base font-semibold text-fg">
            Adjust the plan
          </h2>
          <button
            type="button"
            onClick={onReset}
            disabled={leversEqual(levers, defaults)}
            className="px-3 py-1.5 rounded-lg border border-line text-sm font-medium text-fg-secondary hover:bg-surface-sunken transition-colors disabled:opacity-50 disabled:hover:bg-transparent"
          >
            Reset to defaults
          </button>
        </div>
        <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
          <FireLeverSlider
            id="projection-real-return"
            label="Real return"
            value={levers.realReturnPct}
            {...ranges.realReturnPct}
            format={formatRatePct}
            onChange={(v) => onChange({ realReturnPct: v })}
            modified={levers.realReturnPct !== defaults.realReturnPct}
          />
          <FireLeverSlider
            id="projection-spending"
            label="Annual spending"
            value={levers.annualSpending}
            {...ranges.annualSpending}
            format={(v) => formatUsd(v, { wholeDollars: true })}
            onChange={(v) => onChange({ annualSpending: v })}
            modified={levers.annualSpending !== defaults.annualSpending}
          />
          <FireLeverSlider
            id="projection-tax-rate"
            label="Effective tax rate"
            value={levers.effectiveTaxRatePct}
            {...ranges.effectiveTaxRatePct}
            format={formatRatePct}
            onChange={(v) => onChange({ effectiveTaxRatePct: v })}
            modified={
              defaults.effectiveTaxRatePct !== null && levers.effectiveTaxRatePct !== defaults.effectiveTaxRatePct
            }
            disabled={!income}
            hint={income ? undefined : "No income in your Financial Profile"}
          />
          <FireLeverSlider
            id="projection-retirement-age"
            label="Retirement age"
            value={levers.targetRetirementAge}
            {...ranges.targetRetirementAge}
            format={(v) => String(v)}
            onChange={(v) => onChange({ targetRetirementAge: v })}
            modified={levers.targetRetirementAge !== defaults.targetRetirementAge}
          />
        </div>
      </section>

      <section aria-labelledby="projection-view-heading" className={`${cardClass} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="projection-view-heading" className="text-base font-semibold text-fg">
              Projection
            </h2>
            <p className="text-sm text-fg-muted mt-0.5">In today&apos;s dollars</p>
          </div>
          <div role="tablist" aria-label="View" className="flex gap-1">
            {VIEWS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`projection-tab-${key}`}
                aria-selected={view === key}
                aria-controls="projection-view-panel"
                data-state={view === key ? "active" : "inactive"}
                onClick={() => setView(key)}
                className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${
                  view === key ? "bg-surface-muted text-fg" : "text-fg-faint hover:text-fg-secondary"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div role="tabpanel" id="projection-view-panel" aria-labelledby={`projection-tab-${view}`}>
          {view === "chart" ? (
            <ProjectionChart
              runs={runs}
              actualSeries={inputs.actualSeries}
              startYear={startYear}
              asOf={fire.asOf}
              age={fire.age}
              retirementIndex={retireIndex}
            />
          ) : (
            <ProjectionYearTable runs={runs} startYear={startYear} age={fire.age} retirementIndex={retireIndex} />
          )}
        </div>
      </section>

      <section aria-labelledby="projection-scenarios-heading" className={`${cardClass} overflow-x-auto`}>
        <h2 id="projection-scenarios-heading" className="text-base font-semibold text-fg mb-2">
          Scenarios
        </h2>
        <ProjectionScenarioTable
          runs={runs}
          levers={levers}
          startYear={startYear}
          age={fire.age}
          retirementIndex={retireIndex}
        />
      </section>

      <section aria-labelledby="projection-assumptions-heading" className={cardClass}>
        <h2 id="projection-assumptions-heading" className="text-base font-semibold text-fg mb-2">
          Assumptions
        </h2>
        <ProjectionAssumptions inputs={inputs} levers={levers} defaults={defaults} />
      </section>
    </div>
  );
}

function Projections({ inputs }: { inputs: ProjectionInputs }) {
  // "Modified" and "reset" both mean "back to the starting point": what the
  // data said, plus a tax rate the user had to supply because the data had
  // none. A submitted rate joins this page's defaults, so Reset keeps it
  // instead of asking again. It is not shared with the FIRE page.
  const [defaults, setDefaults] = useState(() => defaultProjectionLevers(inputs));
  const [levers, setLevers] = useState<ProjectionLevers>(defaults);

  if (!hasProjectionTaxRate(levers)) {
    return (
      <TaxRatePrompt
        inputId="projection-tax-prompt"
        intro="Your savings come from your Financial Profile income after tax, so the projection needs a tax rate to start from."
        onSet={(pct) => {
          setDefaults((prev) => ({ ...prev, effectiveTaxRatePct: pct }));
          setLevers((prev) => ({ ...prev, effectiveTaxRatePct: pct }));
        }}
      />
    );
  }
  return (
    <ProjectionResults
      inputs={inputs}
      levers={levers}
      defaults={defaults}
      onChange={(patch) => setLevers((prev) => ({ ...prev, ...patch }))}
      onReset={() => setLevers(defaults)}
    />
  );
}

export default function ProjectionsClient({ page }: { page: ProjectionPageState }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-fg">Net Worth Projections</h1>
        <p className="text-sm text-fg-muted mt-1">
          Where your net worth is heading over the next {PROJECTION_YEARS} years, in three scenarios, with your
          properties, loans and rental income alongside your portfolio.
        </p>
      </div>

      {page.state === "no-profile" && (
        <EmptyState href="/financial-profile">Add your Financial Profile to see your projection</EmptyState>
      )}
      {page.state === "no-spending" && (
        <EmptyState href="/transactions">Add or import transactions to estimate your spending</EmptyState>
      )}
      {page.state === "ready" && <Projections inputs={page.inputs} />}
    </div>
  );
}
