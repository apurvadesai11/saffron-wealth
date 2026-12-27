# 0019 — Rental income runs until its linked property is archived; unlinked rent is perpetual

**Status:** Accepted · **Origin:** Net worth projections plan (roadmap #3)
**Code:** `isRentalStreamCounted` and `buildFireInputs` in `lib/fire-inputs.ts`; `FinancialProfileIncome.propertyAccountId` in `prisma/schema.prisma`

## Decision

A rental income stream in the Financial Profile can name the `property` account
it comes from. The rule for whether it counts:

- **Linked to an active property:** counted, before and after retirement, for
  the whole projection.
- **Linked to an archived property:** not counted at all. Archiving is how the
  user says "I no longer own this", and the rent goes with it.
- **Not linked to any property:** counted indefinitely, as before.
- **Linked to a hidden property** (`hiddenFromNetWorth`): counted. Hiding means
  "don't count its value", not "no longer owned", so it does not stop the rent.

The rule lives in `buildFireInputs`, not in the projection, so both pages
read the same income. Rent from an archived property leaves the gross income,
the cash income the derived tax rate compares against the bank, and the retired
contribution, on the FIRE page and the projections page alike. That changes the
FIRE numbers for anyone who has such a stream, and it is the point: two pages
that disagree about the same working year are wrong, and rent from a property
you no longer own is wrong on both.

A profile version that links an archived property is still a valid version.
Re-saving it works, for the same reason an archived account can stay a
contribution target. The editor offers an archived property only when the
current version already names it.

If a linked account is later re-typed away from `property`, it is still an
active account, so its rent still counts. The editor lists the link flagged
"no longer a property", and saving a profile that still carries it is refused
until the user unlinks it, as for an ineligible contribution target.

## Why archive, rather than a sale date

The app already has one place where the user says a property is gone. A sale
date on the stream would be a second place that has to agree with it, and the
two would drift: an archived property whose stream still pays, or a stream that
ends while the property is still on the Net Worth page. A planned future sale
is a different feature (a sale year that also moves the equity into the
portfolio) and belongs with Real estate detail (#7).

## Rejected alternatives

- **"Any active property means all rent counts."** Right with one property and
  wrong with two: selling one duplex would leave the other's rent paying for
  both. Only a per-stream link gets that case right.
- **An end date on the income stream.** It duplicates what archiving the
  property already says, see above.
- **Applying the rule only on the projections page.** FIRE would keep counting
  rent from a property the user no longer owns, and the two pages would give
  different answers about the same year.

## Cost if wrong

The link is one nullable column, `propertyAccountId`, with `onDelete: SetNull`,
and the rule is one predicate. Removing the rule means deleting the predicate;
the column can stay unused without harm.
