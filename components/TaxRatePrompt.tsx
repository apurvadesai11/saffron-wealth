"use client";

import { useState } from "react";

// The tax-rate gate shared by the FIRE calculator and the projections page.
// Nothing else on either page may run before the user has given a rate, so an
// unusable entry reads as "no rate yet" rather than as 0.
const TAX_RATE_MIN = 0;
const TAX_RATE_MAX = 60;

// Null for an empty or unparseable entry and for one outside the allowed
// range. fire-levers' own grid cleaning would turn NaN into 0, which would
// quietly open the gate on a rate nobody typed.
function parseTaxRate(text: string): number | null {
  if (text.trim() === "") return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= TAX_RATE_MIN && value <= TAX_RATE_MAX ? value : null;
}

const labelClass = "block text-sm font-medium text-fg-secondary mb-1";
const controlClass =
  "w-full border border-line rounded-lg px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent-ring";

interface Props {
  // Said above the field: why the page needs a rate, in the page's own words.
  intro: string;
  // Distinct per page so a label never points at another page's input.
  inputId: string;
  onSet: (pct: number) => void;
}

// The rate commits on submit, not on every keystroke: "2" on the way to "25" is
// a valid rate, and committing it would swap this form for the results and
// drop the focus before the second digit arrived.
export default function TaxRatePrompt({ intro, inputId, onSet }: Props) {
  const [text, setText] = useState("");
  // Set by a submit that could not be used; cleared as soon as the entry changes.
  const [rejected, setRejected] = useState(false);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const rate = parseTaxRate(text);
        if (rate === null) setRejected(true);
        else onSet(rate);
      }}
      className="bg-surface rounded-2xl shadow-sm p-6 max-w-md space-y-3"
    >
      <p className="text-sm text-fg-muted">{intro}</p>
      <div>
        <label htmlFor={inputId} className={labelClass}>
          Effective tax rate (%)
        </label>
        <div className="flex items-center gap-3">
          <input
            id={inputId}
            type="number"
            inputMode="decimal"
            min={TAX_RATE_MIN}
            max={TAX_RATE_MAX}
            step="any"
            value={text}
            aria-invalid={rejected ? true : undefined}
            onChange={(e) => {
              setText(e.target.value);
              setRejected(false);
            }}
            className={controlClass}
          />
          <button
            type="submit"
            className="shrink-0 bg-accent-solid text-on-solid rounded-lg py-2 px-4 text-sm font-medium hover:bg-accent-solid-hover transition-colors"
          >
            Calculate
          </button>
        </div>
        <p className="text-xs text-fg-faint mt-1.5">We couldn&apos;t estimate this from your transactions.</p>
        {rejected && (
          <p className="text-xs text-danger-muted mt-1.5">
            Enter a rate from {TAX_RATE_MIN} to {TAX_RATE_MAX}.
          </p>
        )}
      </div>
    </form>
  );
}
