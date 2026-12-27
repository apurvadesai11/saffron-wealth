import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { prisma } from "../lib/prisma";
import { createAccount } from "../lib/accounts";
import { saveFinancialProfile } from "../lib/financial-profile";

// The worker-scoped user is shared with every other spec in the worker (and
// other specs leave accounts behind), so this spec asserts on what the page
// says about its own accounts rather than on the net worth total, and removes
// the profile versions and accounts it created. Synthetic, invented data only
// (see CLAUDE.md's privacy rule).

async function enterTaxRate(page: Page) {
  await page.getByLabel("Effective tax rate (%)").fill("25");
  await page.getByRole("button", { name: "Calculate" }).click();
}

test.describe("Net Worth Projections page", () => {
  const accountIds: string[] = [];

  test.afterEach(async ({ authedUser }) => {
    await prisma.financialProfile.deleteMany({ where: { userId: authedUser.id } });
    await prisma.account.deleteMany({ where: { id: { in: accountIds } } });
    accountIds.length = 0;
  });

  test("projects 100 years, counts rent while its property is owned, and stops when it is archived", async ({
    page,
    authedUser,
  }) => {
    const stamp = Date.now();
    const propertyName = `E2E Rental duplex ${stamp}`;
    const property = await createAccount(authedUser.id, {
      name: propertyName, type: "property", institution: null, balance: 400000, appreciationRatePct: 4,
    });
    const brokerage = await createAccount(authedUser.id, {
      name: `E2E Projection Brokerage ${stamp}`, type: "brokerage", institution: null, balance: 250000,
    });
    const card = await createAccount(authedUser.id, {
      name: `E2E Projection Card ${stamp}`, type: "credit_card", institution: null, balance: 2000,
    });
    accountIds.push(property.id, brokerage.id, card.id);

    // The RSU stream is what makes the tax prompt always appear: RSUs are not
    // cash income, so there is no bank deposit to infer a rate from, whatever
    // today's date is relative to the fixed fixture dates.
    await saveFinancialProfile(authedUser.id, {
      age: 35,
      targetRetirementAge: 55,
      expectedRealReturnPct: 5,
      safeWithdrawalRatePct: 4,
      inflationPct: 2.5,
      filingStatus: null,
      employerMatch: null,
      incomeStreams: [
        { kind: "rsu", label: null, annualAmount: 60000, frequency: "quarterly", propertyAccountId: null },
        { kind: "rental", label: null, annualAmount: 12000, frequency: "monthly", propertyAccountId: property.id },
      ],
      contributionTargets: [],
    });

    await page.goto("/");
    await page.getByRole("link", { name: "Projections", exact: true }).click();
    await expect(page).toHaveURL("/projections");
    await expect(page.getByRole("heading", { name: "Net Worth Projections", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Projections", exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );

    // Nothing is projected before there is a rate.
    const today = page.getByRole("region", { name: "Today's net worth", exact: true });
    await expect(today).toHaveCount(0);
    await enterTaxRate(page);

    await expect(today).toBeVisible();
    await expect(today.getByText(/^-?\$[\d,]+/)).toBeVisible();
    for (const scenario of ["Conservative", "Base", "Optimistic"]) {
      await expect(page.locator(`tr[data-scenario="${scenario}"]`)).toBeVisible();
    }

    // The table is the exact answer behind the chart: one row a year, through
    // this year + 100.
    const lastYear = new Date().getFullYear() + 100;
    await page.getByRole("tab", { name: "Table" }).click();
    await expect(page.locator(`tr[data-year="${lastYear}"]`)).toHaveCount(1);

    // The rental stream is counted while its property is in the accounts.
    const assumptions = page.getByRole("region", { name: "Assumptions" });
    await expect(
      assumptions.getByText(`Rental income: $12,000 a year from ${propertyName}, for as long as you own it`),
    ).toBeVisible();

    // A moved lever is marked, and Reset puts it back. ArrowLeft is one step
    // down on a native range input.
    const realReturn = page.getByRole("slider", { name: "Real return" });
    const startingReturn = await realReturn.inputValue();
    await realReturn.focus();
    await realReturn.press("ArrowLeft");
    await expect(realReturn).not.toHaveValue(startingReturn);
    await expect(realReturn.locator("xpath=..")).toHaveAttribute("data-modified", "true");
    await page.getByRole("button", { name: "Reset to defaults" }).click();
    await expect(realReturn).toHaveValue(startingReturn);
    await expect(realReturn.locator("xpath=..")).toHaveAttribute("data-modified", "false");

    // Removing the property (archiving it) stops its rent. The levers are not
    // saved, so coming back asks for the rate again.
    await page.getByRole("link", { name: /Net Worth/ }).click();
    await expect(page).toHaveURL("/net-worth");
    await page.getByRole("button", { name: `Archive ${propertyName}` }).click();
    await page.getByRole("button", { name: /^Yes, archive/ }).click();
    await expect(page.locator("[data-bucket]").getByText(propertyName)).toHaveCount(0);

    await page.getByRole("link", { name: "Projections", exact: true }).click();
    await expect(page).toHaveURL("/projections");
    await enterTaxRate(page);
    await expect(
      page
        .getByRole("region", { name: "Assumptions" })
        .getByText(`Rental income: not counted, because ${propertyName} has been removed`),
    ).toBeVisible();
  });
});
