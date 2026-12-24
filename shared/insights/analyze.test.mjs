import assert from 'node:assert/strict'
import test from 'node:test'
import { analysis, insightId } from '../contracts/analysis.ts'
import { analyze, groupSavings } from './analyze.ts'
import { carKwh, carRules, savingRules } from './saving.ts'
import {
  answersWith,
  billOf,
  panels,
  production,
  prologue,
  solarWith,
} from './samples.mjs'
import { describeRoof } from './solar.ts'
import { changeBetween } from './why.ts'
import { wordsFor } from './wording.ts'

const run = (bill, answers, { earlier = [], made = production, planes } = {}) =>
  analysis.parse({
    insights: analyze({
      bill,
      earlierBills: earlier,
      answers,
      production: made ?? undefined,
      planes,
    }),
  }).insights
const find = (id, ...input) => run(...input).find((each) => each.id === id)
const none = (id, ...input) => assert.equal(find(id, ...input), undefined, id)
const near = (value, expected, within = 0.005) =>
  assert.ok(Math.abs(value - expected) <= within, `${value} is not ${expected}`)
const text = (item) => wordsFor(item).text

const summer = billOf('noSolar')
const solar = billOf('nem2')
const selling = billOf('solarBilling')
const home = answersWith()
/** The sample's prices: summer 59.8¢ at the peak and 33.8¢ off it. */
const peak = 0.391 + 0.20086 + 0.00591 + 0.00619
const off = 0.247 + 0.0849 + 0.00591 + 0.00619
const weeks = 365 / 7 / 12

const timed = (on, rest, prices = [0.604, 0.344], changes = {}) => ({
  ...summer,
  surcharge: undefined,
  periods: [
    ['on-peak', on, prices[0]],
    ['off-peak', rest, prices[1]],
  ].map(([period, imports, delivery]) => ({
    season: 'summer',
    period,
    imports,
    delivery,
    generation: 0,
  })),
  ...changes,
})
const june = { startsOn: '2026-06-01', endsOn: '2026-06-30' }

test('W1 splits a higher cost into parts that add up exactly', () => {
  const before = timed(136, 484, undefined, june)
  const after = timed(222, 363)
  const { values } = find('W1', after, home, { earlier: [before] })
  near(values.total, 10.32)
  near(values.use, -14.04)
  near(values.timing, 24.36)
  near(values.price, 0, 1e-9)
  assert.ok(
    Math.abs(values.use + values.timing + values.price - values.total) < 1e-9,
  )
  const raised = changeBetween(before, timed(222, 363, [0.7, 0.4]))
  assert.ok(raised.price > 0)
  near(raised.use + raised.timing + raised.price, raised.total, 1e-9)
  // More kWh, a lower cost, one bill or a missing price say nothing.
  none('W1', timed(222, 500), home, { earlier: [before] })
  none('W1', timed(100, 400), home, { earlier: [before] })
  none('W1', after, home)
  const unread = structuredClone(after)
  delete unread.periods[0].generation
  none('W1', unread, home, { earlier: [before] })
  // Bills from two seasons compare evenings with the rest of the day.
  const winter = timed(0, 0, undefined, {
    startsOn: '2026-10-02',
    endsOn: '2026-10-31',
  })
  winter.periods = [
    { season: 'winter', period: 'mid-peak', imports: 150, delivery: 0.5 },
    { season: 'winter', period: 'off-peak', imports: 200, delivery: 0.37 },
    {
      season: 'winter',
      period: 'super-off-peak',
      imports: 200,
      delivery: 0.33,
    },
  ].map((row) => ({ ...row, generation: 0 }))
  const moved = changeBetween(after, winter)
  near(moved.use + moved.timing + moved.price, moved.total, 1e-9)
})

test('W2 compares the share of kWh with the share of cost', () => {
  const { values } = find('W2', summer, home)
  near(values.kwh, 222 / 812, 1e-9)
  assert.ok(values.cost > values.kwh)
  // July 2026 has 22 summer weekdays before the 31st, five hours each.
  near(values.flat, (22 * 5) / (30 * 24), 1e-9)
  none('W2', timed(110, 890), home)
  none('W2', billOf('tiered'), home)
  none('W2', solar, solarWith())
})

test('W3 needs a season change and a time-of-use plan', () => {
  const item = find('W3', solar, solarWith())
  assert.equal(item.labels.season, 'winter')
  assert.ok(item.values.difference < 0)
  assert.match(text(item), /started on October 1.* less a month/)
  none('W3', summer, home)
  const spring = billOf('noSolar', {
    startsOn: '2026-05-20',
    endsOn: '2026-06-18',
  })
  assert.match(text(find('W3', spring, home)), /June 1.* more a month/)
  none('W3', { ...spring, plan: 'D' }, home)
  none('W3', { ...spring, plan: undefined }, home)
})

test('W4 keeps money from other months apart', () => {
  near(find('W4', billOf('settlement'), solarWith()).values.amount, 854.5)
  none('W4', solar, solarWith())
  const unread = billOf('nem2', { otherAmounts: [{ kind: 'settlement' }] })
  const item = find('W4', unread, solarWith())
  assert.equal(item.values.amount, undefined)
  assert.match(text(item), /covers more than one month/)
})

test('W5 starts at a 5% change in either direction', () => {
  const daily = (lastYear, thisYear) => [
    { ...summer, dailyUse: { lastYear, thisYear } },
    home,
  ]
  near(find('W5', ...daily(100, 95)).values.change, -0.05, 1e-9)
  near(find('W5', ...daily(100, 105)).values.change, 0.05, 1e-9)
  for (const [last, now] of [
    [100, 96],
    [100, 104],
    [0, 12],
    [10, -2],
  ])
    none('W5', ...daily(last, now))
  none('W5', { ...summer, dailyUse: undefined }, home)
  assert.doesNotMatch(text(find('W5', solar, solarWith())), /habits/)
})

test('N1 and N2 value a kWh sent under each program', () => {
  const noon = 0.247 + 0.0749 + solar.surcharge
  const nem2 = find('N1', solar, solarWith())
  near(nem2.values.sent, noon - 0.01164, 1e-9)
  assert.deepEqual(nem2.notes, [])
  const old = billOf('nem1')
  const nem1 = find(
    'N1',
    old,
    solarWith({ approval: { approved: 'before-2017' } }),
  )
  near(nem1.values.sent, 0.247 + 0.0749 + old.surcharge, 1e-9)
  const unsure = {
    approved: 'unsure',
    movedInFirst: true,
    livedHereSince: 'before-2017',
  }
  assert.ok(
    find('N1', old, solarWith({ approval: unsure })).notes.includes(
      'nem2-assumed',
    ),
  )
  const sbp = find('N2', selling, solarWith())
  near(sbp.values.sent, 0.06, 1e-9)
  none('N1', selling, solarWith())
  none('N2', solar, solarWith())
  none('N1', summer, home)
})

test('N3 needs a surplus for the year, and N4 an approval', () => {
  near(find('N3', solar, solarWith()).values.worth, 240 * 0.01943, 1e-9)
  none('N3', { ...solar, yearToDateNet: 0 }, solarWith())
  none('N3', { ...solar, yearToDateNet: undefined }, solarWith())
  const years = (approved) =>
    text(find('N4', solar, solarWith({ approval: { approved } })))
  assert.match(years('before-2017'), /end by 2037/)
  assert.match(years('2017-2023'), /between 2037 and 2043/)
  assert.match(years(null), /20 years from your solar approval/)
  none('N4', selling, solarWith())
})

test('A1 and A2 count only summer weekdays', () => {
  const habits = { airConditioning: true }
  const item = find('A2', summer, answersWith({ habits }))
  const day = 2.7 * (365 / 12) * (5 / 7) * (peak - off)
  near(item.range.low, day, 1e-6)
  near(item.range.high, 2 * day, 1e-6)
  const sun = find('A1', selling, solarWith({ habits }))
  assert.ok(sun.range.low > item.range.low)
  none('A1', solar, solarWith({ habits }))
  none('A2', summer, home)
  none('A2', billOf('tiered'), answersWith({ habits }))
})

test('L1 and L2 save the price difference on peak days', () => {
  const item = find('L1', summer, answersWith({ habits: { dryerLoads: 4 } }))
  near(item.values.saving, 4 * weeks * (5 / 7) * 2.15 * (peak - off), 1e-6)
  near(item.range.high / item.values.saving, 1.15, 1e-9)
  const runs = find(
    'L2',
    summer,
    answersWith({ habits: { dishwasherRuns: 4 } }),
  )
  near(runs.values.saving / item.values.saving, 1.1 / 2.15, 1e-9)
  // Only three of the five hours from 4 to 9 pm cost more on this plan.
  const later = find(
    'L1',
    { ...summer, plan: 'TOU-D-5-8PM' },
    answersWith({ habits: { dryerLoads: 4 } }),
  )
  near(later.values.saving / item.values.saving, 0.6, 1e-9)
  none('L1', summer, home)
  none('L2', summer, home)
  none(
    'L1',
    { ...summer, plan: undefined },
    answersWith({ habits: { dryerLoads: 4 } }),
  )
})

test('Nobody moves more electricity than they bought at the peak', () => {
  const habits = {
    airConditioning: true,
    dryerLoads: 10,
    dishwasherRuns: 10,
    ev: 'yes',
    charging: 'evening',
  }
  const bill = timed(40, 400)
  const items = run(bill, answersWith({ habits }))
  const [cooling, dryer, dishes, car] = ['A2', 'L1', 'L2', 'E3'].map((id) =>
    items.find((each) => each.id === id),
  )
  const { limit } = cooling.values
  assert.ok(limit < 1)
  const moved =
    2.7 * 1.5 * (365 / 12) * (5 / 7) * limit +
    (dryer.values.kwh + dishes.values.kwh) * limit +
    car.values.kwh * (5 / 7)
  near(moved, (40 / 30) * (365 / 12), 1e-6)
  assert.match(wordsFor(dryer).how.join(' '), /less evening use/)
})

test('L3 appears only without load answers and above an even spread', () => {
  const item = find('L3', summer, home)
  near(item.values.saving, 222 * 0.1 * (365 / 12 / 30) * (peak - off), 1e-6)
  none('L3', summer, answersWith({ habits: { dryerLoads: 1 } }))
  none('L3', timed(110, 890), home)
  none('L3', { ...summer, periods: [] }, home)
})

test('E1 prices the miles at the charging time', () => {
  const car = (habits) => answersWith({ habits: { ev: 'yes', ...habits } })
  const known = find('E1', summer, car({ weeklyMiles: 210, charging: 'night' }))
  near(known.values.kwh, (210 * 365 * 0.3) / 7 / 12, 1e-9)
  near(known.values.cost, known.values.kwh * off, 1e-9)
  near(
    known.values.share,
    known.values.cost / (summer.monthCost * (365 / 360)),
    1e-9,
  )
  const usual = find('E1', summer, car({}))
  near(usual.values.kwh, (10812 * 0.3) / 12, 1e-9)
  assert.deepEqual(usual.notes, ['usual-miles', 'night-charging-assumed'])
  none('E1', summer, home)
  none('E1', { ...summer, plan: undefined }, car({}))
  // A home with a small solar bill gets the dollars, not a share over 100%.
  const small = find('E1', solar, solarWith({ habits: { ev: 'yes' } }))
  assert.equal(small.values.share, undefined)
})

test('E2 and E3 compare charging times, with and without solar', () => {
  const habits = { ev: 'yes', weeklyMiles: 100, charging: 'evening' }
  const alone = find('E3', summer, answersWith({ habits }))
  const mid = 0.327 + 0.1221 + 0.00591 + 0.00619
  const evening = (5 * peak + 2 * mid) / 7
  near(alone.values.saving, alone.values.kwh * (evening - off), 1e-6)
  const sun = find('E2', selling, solarWith({ habits }))
  near(sun.values.credit, 0.06, 1e-9)
  assert.ok(sun.values.saving > alone.values.saving)
  none('E2', summer, answersWith({ habits }))
  none('E3', selling, solarWith({ habits }))
  for (const charging of ['day', null]) {
    none('E2', selling, solarWith({ habits: { ...habits, charging } }))
    none('E3', summer, answersWith({ habits: { ...habits, charging } }))
  }
})

test('E4 gives a planned car its best and worst cost', () => {
  const habits = { ev: 'planning', weeklyMiles: 100 }
  const { values } = find('E4', summer, answersWith({ habits }))
  assert.ok(values.evening > values.night)
  none('E1', summer, answersWith({ habits }))
  none('E4', summer, home)
  const usual = find('E4', summer, answersWith({ habits: { ev: 'planning' } }))
  assert.ok(usual.notes.includes('usual-miles'))
  const tiered = find('E4', billOf('tiered'), answersWith({ habits }))
  near(tiered.values.night, tiered.values.kwh * 0.393, 1e-9)
  assert.doesNotMatch(text(tiered), /9 pm/)
})

test('The car rules work with any car’s own efficiency', () => {
  const habits = answersWith({
    habits: { ev: 'yes', weeklyMiles: 250, charging: 'evening' },
  }).habits
  const saver = { bill: timed(600, 400), habits, solar: false, program: null }
  const monthly = (250 * 365) / 7 / 12
  near(carKwh(250, prologue), monthly * 0.33, 1e-9)
  // A pack's size and range alone would miss what charging loses.
  assert.ok(prologue.kwhPerMile > prologue.packKwh / prologue.rangeMiles)
  const car = (...input) =>
    savingRules(saver, ...input).find(({ id }) => id === 'E3')
  const usual = car()
  const own = car(prologue)
  near(own.values.saving / usual.values.saving, 1.1, 1e-9)
  const [cost] = carRules(saver, prologue)
  near(cost.values.cost, monthly * 0.33 * cost.values.price, 1e-9)
  assert.doesNotMatch(
    JSON.stringify(run(saver.bill, answersWith({ habits }))),
    /honda|prologue/i,
  )
})

test('S1 splits the solar, and S2 asks about the count', () => {
  const split = find('S1', selling, solarWith())
  near(split.values.made, 7.2 * 175 * (30 / 31), 1e-6)
  near(split.values.used + split.values.sent, split.values.made, 1e-9)
  const low = solarWith({ panelEstimate: panels(5, 'estimated') })
  none('S1', selling, low)
  const check = find('S2', selling, low)
  assert.deepEqual(check.notes, ['roof-assumed', 'panels-estimated'])
  assert.equal(check.values.used, undefined)
  none('S2', selling, solarWith())
  for (const id of ['S1', 'S2']) {
    none(id, selling, solarWith(), { made: null })
    none(id, selling, solarWith({ panelEstimate: null }))
    none(id, { ...selling, exports: undefined }, solarWith())
  }
})

test('B1 needs evening use and a home without a battery', () => {
  const item = find('B1', selling, solarWith())
  assert.ok(item.range.low < item.range.high)
  assert.ok(item.notes.includes('one-season'))
  none('B1', selling, solarWith({ habits: { battery: true } }))
  none('B1', billOf('nem1', { periods: [] }), solarWith())
  const winter = billOf('noSolar', {
    startsOn: '2026-11-01',
    endsOn: '2026-11-30',
  })
  winter.periods = winter.periods.map((row) => ({
    ...row,
    season: 'winter',
    period:
      { 'on-peak': 'mid-peak', 'mid-peak': 'super-off-peak' }[row.period] ??
      row.period,
  }))
  const both = find('B1', winter, home, { earlier: [summer] })
  assert.ok(!both.notes.includes('one-season'))
})

test('U1 is for homes without panels, and U2 and U3 for the rest', () => {
  const first = find('U1', summer, home)
  assert.ok(first.values.withBattery > first.values.firstYear)
  none('U1', summer, home, { made: null })
  none('U1', solar, solarWith())
  const more = find('U2', solar, solarWith())
  assert.equal(more.values.kilowatts, 1)
  const large = find('U2', solar, solarWith({ panelEstimate: panels(50) }))
  near(large.values.kilowatts, 2, 1e-9)
  const unknown = find('U2', solar, solarWith({ panelEstimate: null }))
  assert.equal(unknown.values.kilowatts, 1)
  assert.ok(unknown.notes.includes('example-size'))
  none('U2', summer, home)
  none('U2', solar, solarWith(), { made: null })
  assert.ok(find('U3', solar, solarWith()))
  none('U3', solar, solarWith({ habits: { battery: true } }))
  assert.ok(find('U2', solar, solarWith({ habits: { battery: true } })))
})

test('R1 to R3 look ahead and back', () => {
  const { values } = find('R1', summer, home)
  near(values.later / values.now, 0.385 / 0.328, 1e-9)
  const planned = find(
    'R1',
    summer,
    answersWith({ habits: { ev: 'planning' } }),
  )
  near(
    planned.values.now - values.now,
    find('E4', summer, answersWith({ habits: { ev: 'planning' } })).values
      .night,
    1e-9,
  )
  none('R1', { ...summer, monthCost: undefined }, home)
  none('R1', { ...summer, monthCost: -4 }, home)
  for (const bill of [summer, solar, billOf('tiered')])
    assert.ok(find('R2', bill, home))
  const before = timed(100, 400, [0.5, 0.3], june)
  const own = find('R3', timed(100, 400), home, { earlier: [before] })
  near(own.values.before, 0.5, 1e-9)
  near(own.values.after, 0.604, 1e-9)
  assert.match(
    text(own),
    /50\.0¢ to 60\.4¢ per kWh between June 2026 and July 2026/,
  )
  none('R3', summer, home)
  // A winter bill has no summer price to compare.
  none('R3', solar, solarWith(), { earlier: [summer] })
})

test('Community power never borrows SCE’s generation price', () => {
  const bill = billOf('community')
  const habits = { dryerLoads: 5 }
  assert.ok(find('L1', bill, answersWith({ habits })))
  const unread = structuredClone(bill)
  for (const row of unread.periods) delete row.generation
  none('L1', unread, answersWith({ habits }))
})

test('Savings under $5 a month are grouped', () => {
  const habits = { airConditioning: true, dryerLoads: 1, dishwasherRuns: 1 }
  const { own, small, rest } = groupSavings(
    run(summer, answersWith({ habits })),
  )
  assert.deepEqual(
    own.map(({ id }) => id),
    ['A2'],
  )
  assert.deepEqual(
    small.map(({ id }) => id),
    ['L1', 'L2'],
  )
  near(rest, small[0].values.saving + small[1].values.saving, 1e-9)
  assert.ok(rest < 5)
})

test('Every rule can be said, with a formula and a source', () => {
  const seen = new Map()
  const evening = { ev: 'yes', charging: 'evening' }
  for (const items of [
    run(timed(222, 363), answersWith({ habits: evening }), {
      earlier: [timed(136, 484, undefined, june)],
    }),
    run(
      summer,
      answersWith({
        habits: { airConditioning: true, dryerLoads: 2, dishwasherRuns: 2 },
      }),
    ),
    run(billOf('settlement'), solarWith({ habits: { ev: 'planning' } })),
    run(selling, solarWith({ habits: { airConditioning: true, ...evening } })),
    run(selling, solarWith({ panelEstimate: panels(5) })),
    run(summer, home),
  ])
    for (const item of items) seen.set(item.id, item)
  assert.deepEqual([...seen.keys()].sort(), [...insightId.options].sort())
  for (const item of seen.values()) {
    const { title, text, how } = wordsFor(item)
    assert.ok(title && how.length && item.sources.length, item.id)
    assert.doesNotMatch([text, ...how].join(' '), /NaN|undefined|Infinity/)
  }
})

test('Solar estimates name the measured roof, or say it was assumed', () => {
  const planes = [
    { tilt: 22.4, direction: 178, share: 0.7 },
    { tilt: 18, direction: 268, share: 0.3 },
  ]
  const measured = find('S1', selling, solarWith(), { planes })
  assert.ok(measured.notes.includes('roof-measured'))
  assert.ok(
    wordsFor(measured).how.includes(
      'Your panels’ roof: 22° facing south (70%) and 18° facing west (30%).',
    ),
  )
  const assumed = find('S1', selling, solarWith())
  assert.ok(assumed.notes.includes('roof-assumed'))
  assert.ok(wordsFor(assumed).how.every((line) => !line.includes('roof')))
  // Panels use the roof. A battery on its own doesn't.
  for (const [id, answers] of [
    ['U1', home],
    ['U2', solarWith()],
    ['U3', solarWith()],
  ]) {
    const bill = id === 'U1' ? summer : selling
    assert.ok(find(id, bill, answers).notes.includes('roof-assumed'), id)
    assert.ok(
      find(id, bill, answers, { planes }).notes.includes('roof-measured'),
      id,
    )
  }
  assert.ok(
    !find('B1', selling, solarWith()).notes.some((note) =>
      note.startsWith('roof'),
    ),
  )
  assert.equal(describeRoof([{ tilt: 1, direction: 0, share: 1 }]), 'flat')
  assert.equal(
    describeRoof([{ tilt: 20, direction: 350, share: 1 }]),
    '20° facing north',
  )
  // Sides facing the same way are one, with their average slope.
  assert.equal(
    describeRoof([
      { tilt: 10, direction: 230, share: 0.5 },
      { tilt: 0, direction: 0, share: 0.25 },
      { tilt: 4, direction: 220, share: 0.25 },
    ]),
    '8° facing southwest (75%) and flat (25%)',
  )
})
