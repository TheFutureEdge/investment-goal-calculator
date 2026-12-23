// All money in integer cents. A basis point is 0.01 percentage points.
const limit = 100_000_000_000_000
const maxBalance = 1_000_000_000_000_000
const base = 10000n

function whole(value, min, max, label) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new RangeError(label + ' is outside the supported range.')
  }
  return value
}

// Find the first true integer. Floating point only supplies a starting guess.
// Both sides of the boundary are checked before accepting any result.
function firstTrue(min, max, guess, passes) {
  let lo = min
  let hi = max
  const k = Math.min(max, Math.max(min, Math.trunc(guess)))
  if (passes(k)) {
    if (k === min || !passes(k - 1)) return k
    hi = k - 1
  } else {
    if (k === max) throw new RangeError('Balance is too large. Reduce the return, amount or years.')
    if (passes(k + 1)) return k + 1
    lo = k + 2
  }
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2)
    if (passes(mid)) hi = mid
    else lo = mid + 1
  }
  if (lo > max || !passes(lo)) throw new RangeError('Balance is too large. Reduce the return, amount or years.')
  return lo
}

// A = 1 + annual rate, u = A^(1/12), n/d = A^years.
// End value = fixed + invested*n/d + payment*(n/d - 1)/(u - 1).
// Compare against a threshold in half cents without approximating u.
// At negative rates the inequality reverses. Do not raise a negative
// threshold to an even power. At -100% only the last deposit survives.
function horizon(p, years) {
  const fixed = p.cash - p.debt
  const a = base + BigInt(p.rateBps)
  const n = a ** BigInt(years)
  const d = base ** BigInt(years)
  const start = BigInt(fixed) * d + BigInt(p.invested) * n
  const delta = n - d
  const log = Math.log1p(p.rateBps / 10000)
  const factor = !p.rateBps ? years * 12 : Math.expm1(log * years) / Math.expm1(log / 12)
  const end = fixed + p.invested * (1 + p.rateBps / 10000) ** years

  function reaches(cents, threshold) {
    const gap = BigInt(threshold) * d - 2n * start
    if (gap <= 0n) return true
    const twice = 2n * BigInt(cents)
    if (!delta) return twice * BigInt(12 * years) * d >= gap
    const bound = gap + twice * delta
    if (bound <= 0n) return true
    const left = base * bound ** 12n
    const right = a * gap ** 12n
    return delta > 0n ? left >= right : left <= right
  }

  return {
    minimum: () => firstTrue(0, p.goal + p.debt,
      Math.ceil((p.goal - end) / factor), c => reaches(c, p.goal * 2)),
    meets: c => reaches(c, p.goal * 2),
    // Report only. Round to nearest cent with ties toward positive infinity.
    balance: c => firstTrue(-p.debt, maxBalance, Math.round(end + factor * c),
      amount => !reaches(c, amount * 2 + 1)),
  }
}

export function investmentGoal(input) {
  const p = {}
  for (const name of ['invested', 'cash', 'debt', 'monthly', 'goal']) {
    p[name] = whole(input[name], 0, limit, name)
  }
  p.years = whole(input.years, 1, 50, 'Years')
  p.rateBps = whole(input.rateBps, -10000, 10000, 'Annual return')
  const last = horizon(p, p.years)
  const required = last.minimum()
  const start = p.invested + p.cash - p.debt
  const rows = [{ year: 0, current: start, planned: start }]
  for (let year = 1; year <= p.years; year++) {
    const at = year === p.years ? last : horizon(p, year)
    rows.push({ year, current: at.balance(p.monthly), planned: at.balance(required) })
  }
  const alternativeYears = p.years === 50 ? 49 : p.years + 1
  return {
    ...p, required, extra: Math.max(0, required - p.monthly),
    onTrack: last.meets(p.monthly), rows, alternativeYears,
    alternative: horizon(p, alternativeYears).minimum(),
  }
}

// Parse displayed dollar amounts or percentage points without binary rounding.
function hundredths(value, label, signed = false) {
  const text = String(value).trim()
  if (!/^-?(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(text) || (!signed && text.startsWith('-'))) {
    throw new RangeError('Check ' + label + '. Use up to two decimal places.')
  }
  const [amount, fraction = ''] = text.replace(/^-/, '').split('.')
  return (text.startsWith('-') ? -1 : 1) * Number(amount + fraction.padEnd(2, '0'))
}

export function fromFields(fields) {
  return investmentGoal({
    invested: hundredths(fields.invested, 'investments'),
    cash: hundredths(fields.cash, 'cash'),
    debt: hundredths(fields.debt, 'debt'),
    monthly: hundredths(fields.monthly, 'monthly contribution'),
    rateBps: hundredths(fields.rate, 'annual return', true),
    years: Number(fields.years),
    goal: hundredths(fields.goal, 'target net worth'),
  })
}

export function goalCsv(plan) {
  const decimal = cents => (cents / 100).toFixed(2)
  const rows = plan.rows.map(row => [row.year, ...[
    plan.goal, plan.invested, plan.cash, plan.debt, plan.rateBps, plan.monthly, plan.required,
    row.current, row.planned,
  ].map(decimal)].join(','))
  return ['year,target_usd,initial_investments_usd,cash_usd,debt_usd,annual_return_pct,current_monthly_usd,required_monthly_usd,current_net_worth_usd,goal_plan_net_worth_usd',
    ...rows, ''].join('\r\n')
}
// Turn the exact model output into comparable metrics without parsing display text.
export function scenarioChanges(current, pinned) {
  function values(r) {
    return [
      ['Required monthly', r.required / 100, '$'],
      ['Extra per month', r.extra / 100, '$'],
      ['Final net worth at current pace', r.rows.at(-1).current / 100, '$']
    ]
  }
  const saved = pinned ? values(pinned) : []
  return values(current).map(([label, value, unit], i) => {
    const before = saved[i]?.[1] ?? null
    const change = before === null || value === null ? null : value - before
    return { label, unit, before, value, change }
  })
}
