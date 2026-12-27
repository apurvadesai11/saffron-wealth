# 0018 — Net worth projections are three deterministic scenarios over 100 calendar years, in today's dollars

**Status:** Accepted · **Origin:** Net worth projections plan (roadmap #3)
**Code:** `runProjection` in `lib/projection.ts`; `runScenarios`, `scenarioRealReturn`, `realAppreciation` and `PROJECTION_YEARS` in `lib/projection-levers.ts`; `buildProjectionInputs` in `lib/projection-inputs.ts`

## Decision

`/projections` plots net worth for **100 calendar years from this year**, one
point per year, under three scenarios:

| Scenario | Investment real return |
|---|---|
| Conservative | the real-return lever − 2 points |
| Base | the real-return lever (defaults to the profile's declared real return) |
| Optimistic | the real-return lever + 2 points |

Each scenario is plain compounding, not a replay of history. Only the
investment return differs between them: spending, tax rate, retirement age,
property growth and loans are the same in all three.

The rest of the model, each piece stated so a later change can be checked
against it:

- **100 calendar years, not "until age N".** The horizon does not depend on
  anyone's age, so it runs past any lifespan. Both views print the age beside
  the year, which is what makes that visible. Withdrawals and rent continue
  past any lifespan by construction.
- **Earned income stops at the retirement age.** Until then each year adds
  FIRE's contribution (`gross × (1 − tax) − spending + employer match`,
  decision 0017) on FIRE's mid-year step, `P' = P(1 + r) + C√(1 + r)`
  (decision 0015 §4). Someone already at or past the age starts drawing down in
  year 0.
- **The retired contribution is counted rent after tax, minus spending.** With
  no rent that is minus spending. Rent above spending makes it positive, and
  the portfolio then grows in retirement. Social Security, tax on withdrawals
  and withdrawal sequencing are not modeled; they are roadmap #6.
- **Each property grows at its own appreciation rate.** The rate is stored
  nominal on the `property` account (`Account.appreciationRatePct`) and
  deflated by the profile's inflation rate: `(1 + a) / (1 + inflation) − 1`. A
  nominal rate below inflation is a negative real rate, and the property loses
  value in today's dollars; that is not clamped. `null` means flat real, held
  at today's value.
- **The rate is the user's data.** It is entered on their own accounts. The
  code carries no table of rates by state or region.
- **Loans are held flat** at today's balance until Loan tracking (#5) adds a
  rate and a term.
- **The investable portfolio is floored at 0 when spending goes unmet.** A
  year whose contribution is negative and whose result is below 0 is floored,
  and the first such year is reported as "runs out in YYYY (age N)". The floor
  is a signal, not a loan: the balance can grow again from new money (rent
  above spending), and property and loans keep their own values, so net worth
  need not be 0. A negative *start* (card debt above cash and investments)
  with a non-negative contribution is not a run-out: it carries below zero as
  debt while the contributions pay it down.
- **Everything is in today's dollars.** Year 0 equals the number on the Net
  Worth card (`investable + real estate + other non-investable`), pinned by a
  test.

## Why deterministic, and why not bands

FIRE replays historical windows (0015). That works there because FIRE's
windows are 40 to 70 years, and the table holds enough of them to say
something. A 100-year window fits the 1871–2025 table about 56 times, and
those windows overlap so heavily that they amount to one or two independent
paths. Percentile bands over them would look precise and mean almost nothing.

Three named lines say what they are: a spread of assumptions, not a
distribution of outcomes. The ±2 points are a stated choice and the page prints
them.

## Why a calendar horizon

A horizon tied to the user's age would end at a different year for each user
and would stop before the long tail of rent and withdrawals that the page is
meant to show. A fixed 100 years also keeps the table the same shape for
everyone: 101 rows, this year through this year + 100.

## Rejected alternatives

- **Extending the Net Worth chart.** At 100 years the actual history is a
  sliver, and the levers and scenario table would crowd the landing page. The
  continuation the roadmap asked for happens on the new page: actual history
  leads into the projection.
- **A nominal view.** Nominal figures over 100 years are dominated by
  inflation, and every other page is in today's dollars. A second unit would
  need its own toggle, its own labels and its own tests, for numbers that are
  harder to read.
- **A built-in state or regional appreciation table.** It would put someone's
  guess about a market in the code, go stale without anyone noticing, and
  disagree with what the user actually knows about their own property.
- **Historical windows with percentile bands.** See above.
- **A log axis** to stop the Optimistic line dwarfing the others. A log axis
  cannot show 0, which is exactly where a run-out lands. The table view is the
  exact answer, so a flattened Conservative line costs nothing.

## Cost if wrong

Nothing derived is stored. The scenario spread is the single constant
`SCENARIO_SPREAD_PCT` and the horizon is `PROJECTION_YEARS`, so either changes
on the next load. The only persisted input is `Account.appreciationRatePct`, a
nullable column that is meaningful on its own.
