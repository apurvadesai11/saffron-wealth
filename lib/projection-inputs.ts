// Reduces the FIRE inputs, the accounts and the rental streams to the small
// object the net worth projection page hands its client. Pure — no DB, no
// React. The working-year money is FIRE's (buildFireInputs), so the two pages
// cannot disagree about the same year; this adds what FIRE leaves out: the
// properties, the rest of net worth, and the rent that outlives a paycheck.

import { computeNetWorth } from "./account-utils";
import { buildFireInputs, isRentalStreamCounted } from "./fire-inputs";
import type { NetWorthPoint } from "./net-worth-history";
import { roundToCent } from "./money";
import type {
  Account,
  FinancialProfile,
  MonthlyCpi,
  ProjectionPageState,
  ProjectionProperty,
  ProjectionRentalStream,
  Transaction,
} from "./types";

export function buildProjectionInputs(args: {
  profile: FinancialProfile | null;
  accounts: Account[];
  archivedAccounts: Account[];
  transactions: Transaction[];
  asOf: Date;
  cpi: MonthlyCpi[];
  actualSeries: NetWorthPoint[];
}): ProjectionPageState {
  const { profile, accounts, archivedAccounts, actualSeries } = args;

  // buildFireInputs checks the profile first too, so the order of the two
  // empty states matches the FIRE page.
  if (!profile) return { state: "no-profile" };
  const fire = buildFireInputs({ ...args, profile });
  if (fire.state !== "ready") return { state: fire.state };

  const archivedIds = new Set(archivedAccounts.map((a) => a.id));
  const names = new Map<string, string>();
  for (const a of archivedAccounts) names.set(a.id, a.name);
  for (const a of accounts) names.set(a.id, a.name);

  // The same rule buildFireInputs applied to its own income, so `counted` here
  // and the rent already dropped from fire.grossIncome cannot drift apart.
  const rentalStreams: ProjectionRentalStream[] = profile.incomeStreams
    .filter((s) => s.kind === "rental")
    .map((s) => ({
      label: s.label,
      annualAmount: s.annualAmount,
      propertyName: s.propertyAccountId === null ? null : (names.get(s.propertyAccountId) ?? null),
      counted: isRentalStreamCounted(s, archivedIds),
    }));
  const rentalIncome = roundToCent(rentalStreams.filter((s) => s.counted).reduce((sum, s) => sum + s.annualAmount, 0));

  // A hidden property is left out of net worth entirely, so it is left out of
  // the projection too; otherwise year 0 would not match the Net Worth card.
  const properties: ProjectionProperty[] = accounts
    .filter((a) => a.type === "property" && !a.hiddenFromNetWorth)
    .map((a) => ({ id: a.id, name: a.name, value: a.balance, appreciationRatePct: a.appreciationRatePct }));
  const propertyTotal = properties.reduce((sum, p) => sum + p.value, 0);

  // Whatever net worth holds that is neither investable nor a listed property:
  // loans, and any account the investable total skips. Derived by subtraction
  // from the card's own number so year 0 matches it exactly.
  const otherNonInvestable = roundToCent(computeNetWorth(accounts).netWorth - fire.inputs.portfolio.total - propertyTotal);

  return {
    state: "ready",
    inputs: {
      fire: fire.inputs,
      rentalIncome,
      rentalStreams,
      properties,
      otherNonInvestable,
      startYear: args.asOf.getFullYear(),
      actualSeries,
    },
  };
}
