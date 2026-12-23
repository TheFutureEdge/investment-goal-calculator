import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { investmentGoal, fromFields, goalCsv } from './index.js'
import { renderGoal } from './widget.js'

const base = { invested: 5000000, cash: 1000000, debt: 2000000, monthly: 50000, years: 5, goal: 10000000, rateBps: 0 }
const run = overrides => investmentGoal({ ...base, ...overrides })

test('preserves the initial net worth and solves the zero-return contribution', () => {
  const plan = run({})
  assert.deepEqual(plan.rows[0], { year:0, current:4000000, planned:4000000 })
  assert.deepEqual(plan.rows[5], { year:5, current:7000000, planned:10000000 })
  assert.equal(plan.required, 100000)
  assert.equal(plan.extra, 50000)
  assert.equal(plan.alternative, 83334)
  assert.equal(plan.onTrack, false)
})

test('minimum is on target and one cent less is insufficient', () => {
  for (const [years,rateBps,goal,required] of [
    [5,0,7000000,50000], [5,0,10000000,100000], [5,500,10000000,68108],
    [5,-500,10000000,134456], [10,500,10000000,18499], [5,0,4000000,0],
    [5,400,3500000,0], [1,-10000,4900000,5900000], [1,400,6500000,188241],
    [20,300,10000000,6026],
  ]) {
    const p = { years, rateBps, goal, monthly:required }
    assert.equal(run(p).required, required)
    assert.ok(run(p).onTrack)
    if (required) assert.ok(!run({ ...p, monthly: required - 1 }).onTrack)
  }
})

test('does not award success for a rounded whole dollar or a rounded cent', () => {
  const x = run({ monthly:68107, rateBps:500 })
  assert.equal(x.rows.at(-1).current, 9999998)
  assert.equal(x.rows.at(-1).planned, 10000066)
  assert.equal(x.extra, 1)
  const y = run({ years:1, rateBps:400, goal:6500000, monthly:188240 })
  assert.equal(y.rows.at(-1).current, y.goal)
  assert.ok(!y.onTrack)
})

test('rounds exact half cents up without accumulating root approximation errors', () => {
  assert.equal(run({ invested:87584910, cash:10605535, debt:6621677, monthly:0, rateBps:500 }).rows[1].current,95948014)
  const x = run({ invested:10, debt:0, cash:0, years:1, monthly:0, goal:11, rateBps:500 })
  assert.equal(x.rows[1].current,11)
  assert.equal(x.required,1)
  assert.ok(!x.onTrack)
})

test('exact equality, negative balances and deposits after a complete loss', () => {
  assert.equal(run({ years:1, goal:4250000, rateBps:500, monthly:0 }).required,0)
  const negative = run({ years:50, rateBps:-10000 })
  assert.equal(negative.alternativeYears,49)
  assert.equal(negative.rows.at(-1).current,-950000)
  assert.equal(negative.required,11000000)
  assert.equal(negative.rows.at(-1).planned,negative.goal)
  assert.equal(run({invested:0, cash:0, debt:100, goal:0, years:1}).required,9)
})

test('forecast is monotone in deposits, including at small and negative rates', () => {
  for (const rateBps of [-9999,-400,-1,0,1,400,10000]) {
    for (let years = 1; years <= 10; years++) {
      const p = run({years,rateBps})
      const funded = run({years,rateBps,monthly:p.required})
      assert.ok(funded.onTrack)
      assert.ok(funded.rows.every(r=>r.current===r.planned))
      if (p.required) assert.ok(!run({years,rateBps,monthly:p.required-1}).onTrack)
    }
  }
})

test('alternative deadline agrees with a full second projection', () => {
  const x = run({years:10,rateBps:-50})
  assert.equal(x.alternative, run({years:11,rateBps:-50}).required)
})

test('parses exact cents and decimal percentages without accepting fractional cents', () => {
  const f = { invested:'50000.00', debt:'20000', cash:'10000', monthly:'681.07', rate:'5.00', years:'5', goal:'100000' }
  assert.equal(fromFields(f).extra,1)
  assert.equal(fromFields({...f,rate:'-.25'}).rateBps,-25)
  for (const patch of [{monthly:'1e3'}, {goal:'-1'}, {debt:''}, {cash:'1.001'}, {rate:'-100.01'}, {years:'1.5'}, {rate:'Infinity'}]) {
    assert.throws(() => fromFields({...f,...patch}),RangeError)
  }
})

test('rejects unsafe units, unsupported years and projections out of range', () => {
  for(const patch of [{debt:-1},{goal:NaN},{cash:100000000000001},{years:51},{years:0},{invested:3.14},{years:50,rateBps:10000}]) {
    assert.throws(()=>run(patch),RangeError)
  }
})

test('CSV includes exact results and inputs with no formula fields', () => {
  const rows = goalCsv(run({})).trim().split('\r\n')
  assert.equal(rows.length,7)
  assert.equal(rows.at(-1),'5,100000.00,50000.00,10000.00,20000.00,0.00,500.00,1000.00,70000.00,100000.00')
})

test('example is usable without scripts and demo has no automatic external requests', () => {
  const html = renderGoal()
  assert.equal((html.match(/<input /g)||[]).length,7)
  assert.match(html,/\$70,000/)
  assert.match(html,/\$1,000</)
  assert.doesNotMatch(html,/<form|<iframe|name=|https?:/)
  const file=readFileSync(new URL('demo.html',import.meta.url),'utf8')
  assert.ok(file.includes(html))
  assert.doesNotMatch(file,/\bsrc=|fetch\(|localStorage|XMLHttpRequest/)
})
import { scenarioChanges } from './index.js'
test('compare raw model results with a pinned scenario without changing either', () => {
  const current = investmentGoal(base)
  const original = JSON.stringify(current)
  assert.equal(scenarioChanges(current).length, 3)
  for (const r of scenarioChanges(current)) {
    assert.equal(r.change, null)
    assert.ok(r.value === null || Number.isFinite(r.value))
  }
  for (const r of scenarioChanges(current, current)) assert.equal(r.change, r.value === null ? null : 0)
  assert.equal(JSON.stringify(current), original)
})
