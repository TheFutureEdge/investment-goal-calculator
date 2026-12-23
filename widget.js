import { scenarioChanges, fromFields, goalCsv } from './index.js'

const example = { invested: '50000', cash: '10000', debt: '20000', monthly: '500', rate: '0', years: '5', goal: '100000' }
const inputs = [
  ['goal','Target net worth','$'], ['years','Years','yr'],
  ['invested','Investments','$'], ['monthly','Invested monthly','$'],
  ['cash','Cash','$'], ['debt','Debt owed','$'], ['rate','Annual return','%'],
]
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2 })
const money = n => dollars.format(n / 100)
const yearsText = years => years + (years === 1 ? ' year' : ' years')

function chart(plan) {
  const rows = plan.rows
  const values = rows.flatMap(r => [r.planned, r.current])
  const bottom = Math.min(...values, plan.goal)
  const top = Math.max(...values, plan.goal)
  const y = value => (123 - 109 * (value - bottom) / (top - bottom || 1)).toFixed(2)
  const line = key => rows.map((r, i) => (i * 370 / plan.years).toFixed(2) + ',' + y(r[key])).join(' ')
  return '<svg class="ig-plot" viewBox="-6 0 382 138" aria-hidden="true" focusable="false" fill="none">' +
    '<path d="M0 14h370 M0 68h370 M0 123h370" stroke="#3a665f" />' +
    '<path d="M0 ' + y(plan.goal) + 'h370" stroke="#fef9dd" stroke-dasharray="2 5"/>' +
    '<polygon points="0,123 ' + line('planned') + ' 370,123" fill="#bbef9e" fill-opacity=".09"/>' +
    '<polyline points="' + line('planned') + '" stroke="#c4f4a1" stroke-width="3.5" stroke-linejoin="round"/>' +
    '<polyline points="' + line('current') + '" stroke="#a6dfff" stroke-dasharray="7 4" stroke-width="3" stroke-linejoin="round"/>' +
    '<circle cx="370" cy="' + y(rows.at(-1).planned) + '" r="4.5" fill="#c4f4a1"/>' +
    '<circle cx="370" cy="' + y(rows.at(-1).current) + '" r="3.5" fill="#a6dfff"/></svg>'
}

function result(plan) {
  const end = plan.rows.at(-1)
  const summary = plan.required === 0 ? 'This scenario reaches the target without new deposits.'
    : plan.onTrack ? 'Your current monthly amount covers the target in this scenario.'
      : 'Add ' + money(plan.extra) + ' a month to the current ' + money(plan.monthly) + '.'
  const same = end.current === plan.goal && !plan.onTrack
  return {
    message: money(plan.required) + ' needed per month. ' + summary,
    panel: '<span class="ig-eyebrow">Monthly amount needed</span><strong data-ig-required>' + money(plan.required) +
      '</strong><span class="ig-message">' + summary + (same ? ' The rounded balance hides a shortfall of less than one cent.' : '') + '</span>' +
      '<span class="ig-axis"><span>Today · ' + money(plan.rows[0].current) + '</span><span>Year ' + plan.years + ' · Target ' + money(plan.goal) + '</span></span>' +
      chart(plan) + '<span class="ig-results"><span>Current plan<b data-ig-current>' + money(end.current) +
      '</b></span><span>Goal plan<b data-ig-planned>' + money(end.planned) + '</b></span></span>' +
      '<span class="ig-alt">Over ' + yearsText(plan.alternativeYears) + ', the monthly amount would be <b>' + money(plan.alternative) + '</b>.</span>',
    table: plan.rows.map(r => '<tr><th scope="row">' + (r.year || 'Today') + '</th><td>' +
      money(r.current) + '</td><td>' + money(r.planned) + '</td></tr>').join(''),
  }
}

// Only bundled static inputs and model-produced numbers appear in HTML.
export function renderGoal() {
  const first = result(fromFields(example))
  const controls = inputs.map(([key, label, unit]) => {
    const low = key === 'rate' ? -100 : key === 'years' ? 1 : 0
    const high = key === 'rate' ? 100 : key === 'years' ? 50 : 1e12
    return '<label>' + label + '<span class="ig-control' + (unit === '$' ? '' : ' ig-suffix') + '"><span aria-hidden="true">' + unit + '</span>' +
      '<input aria-label="' + label + '" required autocomplete="off" data-ig="' + key + '" type="number" min="' + low +
      '" max="' + high + '" step="' + (key === 'years' ? 1 : 0.01) + '" value="' + example[key] + '"></span></label>'
  }).join('')
  return '<div class="ig" data-clarity-mask="true">' +
    '<div class="ig-grid"><div class="ig-fields">' + controls +
    '<div class="ig-buttons"><button type="button" data-ig-reset>Reset example</button></div></div>' +
    '<output class="ig-panel" aria-live="off">' + first.panel + '</output></div>' +
    '<span class="ig-sr" role="status" aria-atomic="true"></span>' +
    '<div class="ig-review"><details><summary>Yearly balances</summary>' +
    '<div class="ig-scroll" tabindex="0" role="region" aria-label="Annual balances in US dollars"><table><caption>Net worth at each year end (USD)</caption>' +
    '<thead><tr><th scope="col">Year</th><th scope="col">Current plan</th><th scope="col">Goal plan</th></tr></thead><tbody>' +
    first.table + '</tbody></table></div></details>' +
    '<button type="button" data-ig-save>Download CSV</button></div>' +
    '<noscript>Turn on JavaScript to change these numbers or save the schedule.</noscript></div>'
}

export function mountGoal(root) {
  const compare = createComparison()
  const panel = root.querySelector('output')
  const status = root.querySelector('[role="status"]')
  const table = root.querySelector('tbody')
  const save = root.querySelector('[data-ig-save]')
  const reset = root.querySelector('[data-ig-reset]')
  const details = root.querySelector('details')
  const controls = Array.from(root.querySelectorAll('input[data-ig]'))
  let plan
  function refresh() {
    const invalid = controls.find(el => !el.validity.valid || !el.value.trim())
    for (const el of controls) el.setAttribute('aria-invalid', String(!el.validity.valid || !el.value.trim()))
    try {
      if (invalid) {
        const hint = invalid.step === '1' ? 'Enter a whole number from 1 to 50.'
          : 'Enter a number from ' + invalid.min + ' to ' + invalid.max + ' with up to two decimal places.'
        throw new RangeError('Check ' + invalid.getAttribute('aria-label').toLowerCase() + '. ' + hint)
      }
      plan = fromFields(Object.fromEntries(controls.map(el => [el.dataset.ig, el.value])))
      const rendered = result(plan)
      panel.innerHTML = rendered.panel
      compare(panel, plan)
      table.innerHTML = rendered.table
      status.textContent = rendered.message
    } catch (err) {
      if (!(err instanceof RangeError)) throw err
      plan = null
      panel.textContent = status.textContent = err.message
      table.textContent = ''
    }
    details.hidden = !plan
    save.disabled = !plan
  }
  function restore() {
    for (const el of controls) el.value = example[el.dataset.ig]
    refresh()
  }
  function download() {
    if (!plan) return
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([goalCsv(plan)], { type: 'text/csv;charset=utf-8' }))
    link.download = 'investment-goal.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  root.addEventListener('input', refresh)
  save.addEventListener('click', download)
  reset.addEventListener('click', restore)
  refresh()
  return () => {
    root.removeEventListener('input', refresh)
    save.removeEventListener('click', download)
    reset.removeEventListener('click', restore)
  }
}

// Scoped to one mount. Only model results are retained, never raw fields or storage.
function createComparison() {
  let pinned
  const format = (value, unit) => {
    if (value === null) return 'Not reached'
    const n = Math.abs(value) < 0.005 ? 0 : value
    return unit === '$' ? n.toLocaleString('en-US', {style:'currency', currency:'USD'})
      : n.toLocaleString('en-US',{maximumFractionDigits:2}) + (unit === '%' ? '%' : ' ' + unit)
  }
  return function show(container, current, context = '') {
    const slot = document.createElement('section')
    slot.className = 'plan-compare'
    slot.setAttribute('aria-label','Compare scenarios')
    function draw() {
      const rows = scenarioChanges(current, pinned?.result)
      slot.replaceChildren()
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = pinned ? 'Clear comparison' : 'Pin these results'
      button.onclick = event => {
        event.stopPropagation()
        pinned = pinned ? undefined : { result:current, context }
        draw()
        slot.querySelector('button').focus({preventScroll:true})
      }
      slot.append(button)
      const note = document.createElement('p')
      note.textContent = pinned ? 'Change the inputs to compare against the pinned results in this tab.' : 'Move the deadline or change the assumed return to compare monthly deposits.'
      slot.append(note)
      if (!pinned) return
      const grid = document.createElement('div')
      grid.className = 'plan-values'
      function cell(value, tag = 'span') {
        const el = document.createElement(tag)
        el.textContent = value
        grid.append(el)
      }
      cell('Measure','b')
      cell('Pinned' + (pinned.context ? ' · '+pinned.context : ''),'b')
      cell('Now' + (context ? ' · '+context : ''),'b')
      for (const row of rows) {
        cell(row.label)
        cell(format(row.before,row.unit))
        const delta = row.change
        const label = delta === null ? '' : (delta >= 0.005 ? '+' : '') + format(delta, row.unit === '%' ? 'pp' : row.unit)
        cell(format(row.value,row.unit),'b')
        if (label) {
          const change = document.createElement('small')
          change.textContent = label
          grid.lastChild.append(change)
        }
      }
      slot.append(grid)
      note.textContent = 'Changes below each current value are relative to pinned results.' +
        (rows.some(row=>row.unit === '%' || row.unit === 'pp') ? ' pp means percentage points.' : '')
    }
    draw()
    const first = container.firstElementChild
    if (first) first.after(slot)
    else container.append(slot)
  }
}
