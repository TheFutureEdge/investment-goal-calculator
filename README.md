# Investment Goal Calculator

[Use the calculator on iPulse AI](https://ipulseai.com/tools/investment-goal-calculator)

Compute the smallest monthly contribution that reaches a target net worth.
Compare an existing plan with the required amount and a different time horizon.
Includes a standalone browser calculator, annual balances, a CSV export and
TypeScript declarations. No third-party runtime dependencies.

[Offline demo](https://github.com/TheFutureEdge/investment-goal-calculator/releases/download/v1.1.0/demo.html) · [My Wealth on iPulse AI](https://ipulseai.com/my-wealth#investment-goal-calculator) · [Release](https://github.com/TheFutureEdge/investment-goal-calculator/releases/tag/v1.0.0)

Download the HTML and open it in a modern browser. Your figures stay in that
tab. The optional CSV includes the amounts you entered. Treat it as private.

## Compare two scenarios

Select **Pin these results** and edit your assumptions. Move the deadline or change the assumed return to compare monthly deposits.
The comparison stays in memory until you clear it or leave the calculator.
The download still describes the current plan. The module also exports
`scenarioChanges(current, pinned)` for comparing two calculation results.
It returns the value, the previous figure and the signed change. A missing
checkpoint has no numeric change. Dollar amounts use dollars even when
the underlying model represents a value in cents.

## A five-year goal

A fictional household has $50,000 invested, $10,000 in cash and $20,000 of
debt. At a steady effective annual return of 5%, it would take $681.08
at each month end to reach a $100,000 net worth in five years. Paying
$681.07 instead yields $99,999.98. Rounding to whole dollars first would
hide the gap.

## Install from GitHub

Use the release archive directly with a package manager. Alternatively,
clone this repository and import the module from disk.

```sh
npm install https://github.com/TheFutureEdge/investment-goal-calculator/releases/download/v1.1.0/thefutureedge-investment-goal-calculator-1.1.0.tgz
```

```js
import { investmentGoal, goalCsv } from '@thefutureedge/investment-goal-calculator'

const result = investmentGoal({
  invested: 5_000_000, cash: 1_000_000, debt: 2_000_000,
  monthly: 68_107, goal: 10_000_000, rateBps: 500, years: 5,
})
console.log(result.required, result.extra, result.onTrack) // 68108, 1, false
console.log(result.rows.at(-1)) // { year: 5, current: 9999998, planned: 10000066 }
console.log(goalCsv(result))
```

Use integer cents for money and integer basis points for the rate. Each
input amount may range from zero to one trillion dollars. The annual rate
may range from -10,000 to 10,000 basis points, with 1 to 50 whole years.
Projections above ten trillion dollars raise a RangeError. Balances may be
negative. The goal is a nonnegative nominal net worth, including fixed
cash and subtracting fixed debt once.

`fromFields` accepts decimal strings for the same fields in dollars and
uses `rate` in percentage points instead of `rateBps`. It rejects fractional
cents and fractional basis points. The annual rows start today. The
alternative uses one more year, or 49 years for a 50-year plan.

## Browser widget

```js
import { renderGoal, mountGoal } from '@thefutureedge/investment-goal-calculator/widget'
import '@thefutureedge/investment-goal-calculator/widget.css'

const container = document.querySelector('#calculator')
container.innerHTML = renderGoal()
const dispose = mountGoal(container)
// Call dispose() when removing the widget.
```

The static markup uses only the bundled example. Avoid passing private
figures through server-rendered HTML, URLs, telemetry or session replay.

## Method

Let A be one plus the effective annual rate, u its twelfth root, P the
initial investments, C the contribution paid after each month's growth and
Y the years. With cash and debt fixed, the terminal net worth is

```text
cash - debt + P * A^Y + C * (A^Y - 1) / (u - 1)
```

At zero return the payment factor is 12Y. At a total loss each month
only the final deposit survives. A lower rate can make a longer horizon
more expensive. There is no assumption that extending the plan always helps.

The implementation estimates a starting amount, then checks the exact
inequality with integer arithmetic. For a positive funding gap G after
initial growth, the test compares u with 1 + C * (A^Y - 1) / G. It reverses
the inequality for negative rates and handles nonpositive bounds before
raising nonnegative sides to the twelfth power. That removes the root.
The calculator checks the adjacent cent too. Displayed balances round
to the nearest cent, with exact ties toward positive infinity. The test
for reaching the goal uses the unrounded balance.

This is a deterministic illustration. It excludes taxes, fees, inflation,
changes in debt, fluctuating returns and contribution interruptions. It
does not assess affordability or recommend an investment.

## Development

Use Node 24 and a browser with BigInt support. Run `npm run build` to
regenerate demo.html, `npm test` for the numerical and packaging checks,
and `npm pack --dry-run` to review the archive. Test keyboard controls
and a narrow viewport before a release. See [maintenance](SECURITY.md)
and the [MIT license](LICENSE).
