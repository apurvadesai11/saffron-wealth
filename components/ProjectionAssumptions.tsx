import type { ReactNode } from "react";
import Link from "next/link";
import type { ProjectionInputs, ProjectionLevers } from "@/lib/types";
import { hasIncome } from "@/lib/fire-levers";
import { INCOME_KIND_LABELS } from "@/lib/financial-profile-utils";
import { formatUsd } from "@/lib/money";
import { SCENARIO_SPREAD_PCT, realAppreciation, type ReadyProjectionLevers } from "@/lib/projection-levers";

interface Props {
  inputs: ProjectionInputs;
  // The levers in use now, and the ones the page started from. A row says it
  // was adjusted when its lever has moved off its default, so the panel never
  // describes a number the plan is not using as if it were still the measured one.
  levers: ReadyProjectionLevers;
  defaults: ProjectionLevers;
}

/**
 * Percents as typed, without float dust or trailing zeros: 5 reads "5%",
 * 0.9708737864 reads "0.97%". The scenario table prints its rates the same way.
 */
export function formatRatePct(value: number): string {
  return `${Number(value.toFixed(2))}%`;
}

const whole = (value: number) => formatUsd(value, { wholeDollars: true });

// Rows say where a starting number came from, as the FIRE panel does, and
// flag the ones the user has moved off it.
function Row({ name, term, adjusted = false, children }: { name: string; term: string; adjusted?: boolean; children: ReactNode }) {
  return (
    <div data-row={name} data-adjusted={adjusted ? "true" : "false"} className="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
      <dt className="text-sm font-medium text-fg-secondary">{term}</dt>
      <dd className="mt-1 space-y-1 text-sm text-fg sm:col-span-2 sm:mt-0">{children}</dd>
    </div>
  );
}

function Value({ children }: { children: ReactNode }) {
  return <span className="font-medium">{children}</span>;
}

function Source({ children }: { children: ReactNode }) {
  return <span className="text-fg-muted">{children}</span>;
}

// A lever the user has moved reads differently from a plain source, so a
// changed assumption is easy to spot.
function Adjusted({ children }: { children: ReactNode }) {
  return <span className="text-accent">{children}</span>;
}

const linkClass = "text-accent hover:underline";

export default function ProjectionAssumptions({ inputs, levers, defaults }: Props) {
  const { fire } = inputs;

  const returnAdjusted = levers.realReturnPct !== defaults.realReturnPct;
  const spendingAdjusted = levers.annualSpending !== defaults.annualSpending;
  const retirementAdjusted = levers.targetRetirementAge !== defaults.targetRetirementAge;
  const taxAdjusted =
    defaults.effectiveTaxRatePct !== null && levers.effectiveTaxRatePct !== defaults.effectiveTaxRatePct;

  // The page makes a submitted rate the default, so `defaults` holds a rate
  // the user entered. Only a derived rate can be "estimated from your bank".
  let taxSource: ReactNode;
  if (fire.derivedTaxRatePct === null) {
    taxSource =
      taxAdjusted && defaults.effectiveTaxRatePct !== null ? (
        <Adjusted>{`adjusted by you (you entered ${formatRatePct(defaults.effectiveTaxRatePct)})`}</Adjusted>
      ) : (
        <Source>entered by you</Source>
      );
  } else if (taxAdjusted) {
    taxSource = <Adjusted>{`adjusted by you (estimate was ${formatRatePct(fire.derivedTaxRatePct)})`}</Adjusted>;
  } else {
    taxSource = <Source>estimated from your bank</Source>;
  }

  return (
    <div className="space-y-4">
      <dl className="divide-y divide-line-subtle">
        <Row name="return" term="Real return" adjusted={returnAdjusted}>
          <p>
            <Value>{formatRatePct(levers.realReturnPct)} real</Value>{" "}
            {returnAdjusted ? (
              <Adjusted>{`adjusted by you (was ${formatRatePct(defaults.realReturnPct)})`}</Adjusted>
            ) : (
              <Source>from your Financial Profile</Source>
            )}
          </p>
          <p>
            <Source>{`Conservative and Optimistic are ${SCENARIO_SPREAD_PCT} points below and above it.`}</Source>
          </p>
        </Row>

        <Row name="spending" term="Annual spending" adjusted={spendingAdjusted}>
          <p>
            <Value>{whole(levers.annualSpending)}</Value>{" "}
            {spendingAdjusted ? (
              <Adjusted>{`adjusted by you (measured ${whole(defaults.annualSpending)})`}</Adjusted>
            ) : (
              <Source>measured from your transactions</Source>
            )}
          </p>
        </Row>

        <Row name="tax" term="Effective tax rate" adjusted={taxAdjusted}>
          <p>
            {hasIncome(fire) ? (
              <>
                <Value>{formatRatePct(levers.effectiveTaxRatePct)}</Value> {taxSource}
              </>
            ) : (
              <Source>not applicable — no income in your Financial Profile</Source>
            )}
          </p>
        </Row>

        <Row name="retirement" term="Retirement age" adjusted={retirementAdjusted}>
          <p>
            <Value>{levers.targetRetirementAge}</Value>{" "}
            {retirementAdjusted ? (
              <Adjusted>{`adjusted by you (was ${defaults.targetRetirementAge})`}</Adjusted>
            ) : (
              <Source>from your Financial Profile</Source>
            )}
          </p>
        </Row>
      </dl>

      <ul className="list-disc space-y-1 pl-5 text-sm text-fg">
        <li>Earned income stops at your retirement age.</li>
        {inputs.rentalStreams.map((stream, index) => {
          const label = stream.label ?? INCOME_KIND_LABELS.rental;
          const amount = whole(stream.annualAmount);
          // A stream's position is its only identity: labels repeat.
          const key = `stream-${index}`;
          if (!stream.counted) {
            return (
              <li key={key}>{`${label}: not counted, because ${stream.propertyName ?? "its property"} has been removed`}</li>
            );
          }
          if (stream.propertyName === null) {
            return (
              <li key={key}>
                {`${label}: ${amount} a year, indefinitely (not linked to a property)`}{" "}
                <Link href="/financial-profile" className={linkClass}>
                  Link it in your Financial Profile
                </Link>
              </li>
            );
          }
          return <li key={key}>{`${label}: ${amount} a year from ${stream.propertyName}, for as long as you own it`}</li>;
        })}
        <li>
          After retirement, your spending is withdrawn each year, less rental income. Social Security and taxes on
          withdrawals are not modeled yet.
        </li>
        {inputs.properties.map((property) =>
          property.appreciationRatePct === null ? (
            <li key={property.id}>
              {`${property.name}: no appreciation rate set; held at today's value`}{" "}
              <Link href="/net-worth" className={linkClass}>
                Set one on the Net Worth page
              </Link>
            </li>
          ) : (
            <li key={property.id}>
              {`${property.name}: ${formatRatePct(property.appreciationRatePct)} a year, ${formatRatePct(
                realAppreciation(property.appreciationRatePct, fire.profileInflationPct) * 100,
              )} after inflation.`}
            </li>
          ),
        )}
        <li>Loans are held at today&apos;s balance.</li>
        <li>All figures are in today&apos;s dollars.</li>
      </ul>
    </div>
  );
}
