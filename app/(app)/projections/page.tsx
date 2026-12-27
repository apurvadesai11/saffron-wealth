import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/server";
import {
  listAccounts,
  listArchivedAccounts,
  listAccountsForSeries,
  listBalanceEventsForSeries,
} from "@/lib/accounts";
import { getCurrentFinancialProfile } from "@/lib/financial-profile";
import { listTransactions } from "@/lib/transactions";
import { computeNetWorthSeries } from "@/lib/net-worth-history";
import { MONTHLY_CPI } from "@/lib/cpi-data";
import { buildProjectionInputs } from "@/lib/projection-inputs";
import ProjectionsClient from "@/components/ProjectionsClient";

export default async function ProjectionsPage() {
  // Session is already validated by the (app) layout; re-reading it here is a
  // cache hit (getSession is wrapped in React.cache), not an extra query.
  const session = await getSession();
  if (!session) redirect("/login");

  // The whole transaction history, as on the FIRE page: the spending baseline
  // averages every complete month. The CPI table is read here, on the server,
  // so its rows stay out of the client bundle.
  const [profile, accounts, archivedAccounts, seriesRoster, seriesEvents, transactions] = await Promise.all([
    getCurrentFinancialProfile(session.user.id),
    listAccounts(session.user.id),
    listArchivedAccounts(session.user.id),
    listAccountsForSeries(session.user.id),
    listBalanceEventsForSeries(session.user.id),
    listTransactions(session.user.id),
  ]);

  // The same series the Net Worth chart draws, so the history on this page's
  // chart joins the projection at the number on the Net Worth card.
  const actualSeries = computeNetWorthSeries(seriesEvents, seriesRoster);

  const page = buildProjectionInputs({
    profile,
    accounts,
    archivedAccounts,
    transactions,
    asOf: new Date(),
    cpi: MONTHLY_CPI,
    actualSeries,
  });

  return <ProjectionsClient page={page} />;
}
