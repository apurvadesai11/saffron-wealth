"use client";

import type { IncomeKind, IncomeStream, PayFrequency, PropertyAccountOption } from "@/lib/types";
import {
  DEFAULT_FREQUENCY_BY_KIND,
  INCOME_KINDS,
  INCOME_KIND_LABELS,
  PAY_FREQUENCIES,
  PAY_FREQUENCY_LABELS,
  totalAnnualIncome,
} from "@/lib/financial-profile-utils";
import { parseNumberInput } from "@/lib/financial-profile-validation";

// A row as the form holds it: text exactly as typed, so a half-typed "90,0"
// survives a re-render. FinancialProfileClient converts rows to IncomeStream
// when it builds the request body.
export interface IncomeDraft {
  key: string;
  kind: IncomeKind;
  label: string;
  annualAmount: string;
  frequency: PayFrequency | "";
  // A property account id, or "" for none. Only meaningful on a rental row.
  propertyAccountId: string;
}

// Row identity for React. Never rendered, so the server and the browser
// counting from different places doesn't matter.
let nextKey = 0;
function rowKey(): string {
  nextKey += 1;
  return `income-${nextKey}`;
}

export function newIncomeDraft(kind: IncomeKind = "salary"): IncomeDraft {
  return { key: rowKey(), kind, label: "", annualAmount: "", frequency: DEFAULT_FREQUENCY_BY_KIND[kind] ?? "", propertyAccountId: "" };
}

export function incomeDraftFrom(stream: IncomeStream): IncomeDraft {
  return {
    key: rowKey(),
    kind: stream.kind,
    label: stream.label ?? "",
    annualAmount: String(stream.annualAmount),
    frequency: stream.frequency ?? "",
    propertyAccountId: stream.propertyAccountId ?? "",
  };
}

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

const controlClass =
  "w-full border border-line rounded-lg px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent-ring";
const errorClass = "text-xs text-danger-muted mt-1.5";

function propertyLabel(p: PropertyAccountOption): string {
  const notes = [p.archived ? "removed" : null, p.eligible ? null : "no longer a property"].filter(
    (n): n is string => n !== null,
  );
  return notes.length > 0 ? `${p.name} (${notes.join(", ")})` : p.name;
}

interface Props {
  rows: IncomeDraft[];
  // Built by propertyAccountOptions() in lib/financial-profile-utils.ts.
  properties: PropertyAccountOption[];
  errors: Record<string, string>;
  onChange: (rows: IncomeDraft[]) => void;
}

export default function IncomeStreamsEditor({ rows, properties, errors, onChange }: Props) {
  function update(index: number, patch: Partial<IncomeDraft>) {
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function changeKind(index: number, kind: IncomeKind) {
    const row = rows[index];
    // Carry the frequency along only while it is still the old kind's default
    // — a frequency the user chose is theirs.
    const untouched = row.frequency === "" || row.frequency === DEFAULT_FREQUENCY_BY_KIND[row.kind];
    // A link only means something on a rental row, so leaving rental drops it
    // rather than hiding a value the row would still send.
    const link = kind === "rental" ? {} : { propertyAccountId: "" };
    update(
      index,
      untouched ? { kind, frequency: DEFAULT_FREQUENCY_BY_KIND[kind] ?? "", ...link } : { kind, ...link },
    );
  }

  const total = totalAnnualIncome(
    rows
      .map((row) => parseNumberInput(row.annualAmount))
      .filter((n): n is number => n !== undefined && Number.isFinite(n) && n > 0)
      .map((annualAmount) => ({ annualAmount })),
  );

  return (
    <div className="space-y-3">
      {rows.length === 0 && (
        <p className="text-sm text-fg-faint">
          No income yet. Add each source separately (salary, bonus, RSUs, rental) so later
          planning can tell earned income from the rest.
        </p>
      )}

      {rows.map((row, i) => {
        const n = i + 1;
        const err = (field: string) => errors[`incomeStreams.${i}.${field}`];
        return (
          // Stacked on a phone, a row is four controls deep; the rule is what
          // tells one stream from the next.
          <div
            key={row.key}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start pb-3 border-b border-line-subtle sm:pb-0 sm:border-0"
          >
            <div className="sm:col-span-3">
              <select
                aria-label={`Income ${n} type`}
                aria-invalid={err("kind") ? true : undefined}
                value={row.kind}
                onChange={(e) => changeKind(i, e.target.value as IncomeKind)}
                className={controlClass}
              >
                {INCOME_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {INCOME_KIND_LABELS[kind]}
                  </option>
                ))}
              </select>
              {err("kind") && <p className={errorClass}>{err("kind")}</p>}
            </div>
            <div className="sm:col-span-3">
              <input
                type="text"
                aria-label={`Income ${n} label`}
                aria-invalid={err("label") ? true : undefined}
                placeholder="Label (optional)"
                value={row.label}
                onChange={(e) => update(i, { label: e.target.value })}
                className={controlClass}
              />
              {err("label") && <p className={errorClass}>{err("label")}</p>}
            </div>
            <div className="sm:col-span-2">
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted text-sm">$</span>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`Income ${n} annual amount`}
                  aria-invalid={err("annualAmount") ? true : undefined}
                  placeholder="Per year"
                  value={row.annualAmount}
                  onChange={(e) => update(i, { annualAmount: e.target.value })}
                  className={`${controlClass} pl-7`}
                />
              </div>
              {err("annualAmount") && <p className={errorClass}>{err("annualAmount")}</p>}
            </div>
            <div className="sm:col-span-3">
              <select
                aria-label={`Income ${n} frequency`}
                aria-invalid={err("frequency") ? true : undefined}
                value={row.frequency}
                onChange={(e) => update(i, { frequency: e.target.value as PayFrequency | "" })}
                className={controlClass}
              >
                <option value="">Not specified</option>
                {PAY_FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {PAY_FREQUENCY_LABELS[f]}
                  </option>
                ))}
              </select>
              {err("frequency") && <p className={errorClass}>{err("frequency")}</p>}
            </div>
            {row.kind === "rental" && (
              <div className="sm:col-span-12">
                <p aria-hidden="true" className="text-xs text-fg-faint mb-1">
                  Property
                </p>
                <select
                  aria-label={`Income ${n} property`}
                  aria-invalid={err("propertyAccountId") ? true : undefined}
                  data-state={
                    properties.find((p) => p.id === row.propertyAccountId)?.eligible === false
                      ? "ineligible"
                      : undefined
                  }
                  value={row.propertyAccountId}
                  onChange={(e) => update(i, { propertyAccountId: e.target.value })}
                  className={controlClass}
                >
                  <option value="">None (counts indefinitely)</option>
                  {/* Eligible properties, plus the one this row already holds —
                      the only way a removed or re-typed account appears. */}
                  {properties
                    .filter((p) => p.id === row.propertyAccountId || (p.eligible && !p.archived))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {propertyLabel(p)}
                      </option>
                    ))}
                </select>
                {err("propertyAccountId") && <p className={errorClass}>{err("propertyAccountId")}</p>}
              </div>
            )}
            <div className="sm:col-span-1 flex sm:justify-end">
              <button
                type="button"
                aria-label={`Remove income ${n}`}
                onClick={() => onChange(rows.filter((_, j) => j !== i))}
                className="text-fg-disabled hover:text-fg-muted transition-colors text-xl leading-none px-2 py-1.5"
              >
                ×
              </button>
            </div>
          </div>
        );
      })}

      {errors.incomeStreams && <p className={errorClass}>{errors.incomeStreams}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => onChange([...rows, newIncomeDraft()])}
          className="text-sm font-medium text-accent hover:text-accent-strong transition-colors"
        >
          + Add income
        </button>
        <p className="text-sm text-fg-muted">
          Total annual income{" "}
          <span data-testid="income-total" className="font-semibold text-fg">
            {currency.format(total)}
          </span>
        </p>
      </div>
    </div>
  );
}
