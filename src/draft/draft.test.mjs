import assert from 'node:assert/strict'
import test from 'node:test'
import { parseBill } from '../../shared/bill/parseBill.ts'
import { textOf } from '../../shared/bill/samples.mjs'
import { confirmedCount } from '../../shared/contracts/home.ts'
import { emptyDraft, programOf, reduceDraft } from './draft.ts'
import { canOpen, nextStep, progress, stepsFor } from './steps.ts'
import { loadDraft, saveDraft } from './storage.ts'

const bill = (solar, program) => ({
  type: 'bill',
  bill: {
    issuer: 'SCE',
    startsOn: '2026-07-01',
    endsOn: '2026-07-30',
    address: '1 Test Way, Corona, CA 92882',
    discounted: false,
    periods: [],
    otherAmounts: [],
    history: [],
    solar,
    ...(program && { program }),
  },
})
const confirm = { type: 'address', address: '1 Test Way' }
const panels = (hasPanels) => ({ type: 'panels', hasPanels })
const count = (value) => ({ type: 'count', panels: confirmedCount(value) })
const approved = (answers) => ({ type: 'approval', answers })
const nem2 = approved({ approved: '2017-2023' })
const noEv = { type: 'habits', habits: { ev: 'no', battery: false } }
const habits = { type: 'confirm-habits' }

// Every branch of the flow in docs/plan.md, with the step each answer leads to.
const branches = {
  'solar bill, program on the bill': [
    [bill(true, 'nem2'), 'address'],
    [confirm, 'roof'],
    [count(18), 'habits'],
    [noEv, 'habits'],
    [habits, 'summary'],
  ],
  'solar bill, program unknown': [
    [bill(true), 'address'],
    [confirm, 'roof'],
    [count(18), 'solar'],
    [nem2, 'habits'],
    [noEv, 'habits'],
    [habits, 'summary'],
  ],
  'solar bill, date not remembered': [
    [bill(true), 'address'],
    [confirm, 'roof'],
    [count(18), 'solar'],
    [approved({ approved: 'unsure' }), 'solar'],
    [approved({ movedInFirst: true }), 'solar'],
    [approved({ livedHereSince: '2017-2023' }), 'habits'],
    [noEv, 'habits'],
    [habits, 'summary'],
  ],
  'plans an electric car': [
    [bill(false), 'address'],
    [panels('no'), 'address'],
    [confirm, 'habits'],
    [{ type: 'habits', habits: { ev: 'planning' } }, 'habits'],
    [habits, 'habits'],
    [{ type: 'habits', habits: { charging: 'night' } }, 'summary'],
  ],
  'no solar': [
    [bill(false), 'address'],
    [confirm, 'address'],
    [panels('no'), 'habits'],
    [noEv, 'habits'],
    [habits, 'summary'],
  ],
  'panels not on the bill': [
    [bill(false), 'address'],
    [confirm, 'address'],
    [panels('yes'), 'roof'],
    [count(12), 'solar'],
    [nem2, 'habits'],
    [noEv, 'habits'],
    [habits, 'summary'],
  ],
  'not sure, then no panels': [
    [bill(false), 'address'],
    [confirm, 'address'],
    [panels('unsure'), 'roof'],
    [count(0), 'habits'],
    [noEv, 'habits'],
    [habits, 'summary'],
  ],
}

for (const [name, answers] of Object.entries(branches))
  test(`Flow: ${name}`, () => {
    let draft = emptyDraft()
    assert.equal(nextStep(draft), 'bill')
    let reached = 0
    for (const [action, expected] of answers) {
      draft = reduceDraft(draft, action)
      const step = nextStep(draft)
      assert.equal(step, expected)
      const { current, total } = progress(draft, step)
      assert.ok(current / total >= reached, 'progress moved backward')
      reached = current / total
    }
    assert.equal(reached, 1)
  })

test('A step without its inputs stays closed, and a skipped step never opens', () => {
  let draft = emptyDraft()
  assert.equal(canOpen(draft, 'bill'), true)
  assert.equal(canOpen(draft, 'summary'), false)
  for (const action of [bill(false), confirm, panels('no')])
    draft = reduceDraft(draft, action)
  assert.equal(canOpen(draft, 'address'), true)
  assert.equal(canOpen(draft, 'habits'), true)
  assert.equal(canOpen(draft, 'roof'), false)
  assert.equal(stepsFor(draft).includes('solar'), false)
})

test('Changing an answer clears only what depended on it', () => {
  let draft = emptyDraft()
  for (const action of [bill(true), confirm, count(18), nem2, noEv, habits])
    draft = reduceDraft(draft, action)
  const typing = reduceDraft(draft, { type: 'type-address', text: '2 Oth' })
  assert.deepEqual(typing.panelEstimate, confirmedCount(18))
  assert.equal(nextStep(typing), 'summary')
  const moved = reduceDraft(draft, { ...confirm, address: '2 Other Rd' })
  assert.equal(moved.panelEstimate, null)
  assert.equal(moved.approval.approved, '2017-2023')
  assert.equal(moved.habits.ev, 'no')
  const same = reduceDraft(draft, { ...confirm, address: ' 1 TEST way ' })
  assert.deepEqual(same.panelEstimate, confirmedCount(18))
  const none = reduceDraft(draft, panels('no'))
  assert.equal(none.panelEstimate, null)
  assert.equal(programOf(none), null)
  assert.equal(nextStep(none), 'summary')
})

test('The bill decides the credit rules, even after the count passes zero', () => {
  let draft = reduceDraft(emptyDraft(), bill(true, 'nem2'))
  draft = reduceDraft(draft, count(0))
  assert.equal(programOf(draft), null)
  draft = reduceDraft(draft, count(12))
  assert.deepEqual(programOf(draft), { version: 'nem2', decidedBy: 'bill' })
})

test('A new approval date drops the answers to the old follow-up', () => {
  let draft = reduceDraft(emptyDraft(), bill(true))
  for (const answers of [
    { approved: 'after-2023' },
    { appliedInTime: false },
    { approved: 'unsure' },
  ])
    draft = reduceDraft(draft, approved(answers))
  assert.equal(draft.approval.appliedInTime, null)
  assert.equal(programOf(draft), null)
})

function memory(initial = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    size: () => values.size,
  }
}

test('A draft survives a reload, including an unfinished answer', () => {
  const storage = memory()
  let draft = reduceDraft(emptyDraft(), bill(true))
  draft = reduceDraft(draft, {
    type: 'type-address',
    text: '9 Half Typed',
  })
  assert.equal(saveDraft(storage, draft), true)
  assert.deepEqual(loadDraft(storage), draft)
})

test('Damaged, outdated and expired drafts are discarded', () => {
  const key = 'solar-explorer-draft'
  const draft = reduceDraft(emptyDraft(), bill(true))
  for (const value of [
    '{broken',
    JSON.stringify({ ...draft, version: 0 }),
    JSON.stringify({ ...draft, panelEstimate: confirmedCount(-4) }),
  ])
    assert.equal(loadDraft(memory({ [key]: value })), null)
  const storage = memory()
  saveDraft(storage, draft)
  const later = Date.now() + 91 * 24 * 60 * 60 * 1000
  assert.equal(loadDraft(storage, later), null)
  assert.equal(storage.size(), 0)
})

test('Blocked storage never breaks the flow', () => {
  const blocked = {
    getItem: () => {
      throw Error('blocked')
    },
    setItem: () => {
      throw Error('blocked')
    },
    removeItem: () => {},
  }
  const draft = reduceDraft(emptyDraft(), bill(false))
  assert.equal(loadDraft(blocked), null)
  assert.equal(saveDraft(blocked, draft), false)
})

test('The place Google found is kept, and cleared by a new address', () => {
  const found = {
    placeId: 'place',
    center: { latitude: 33.87, longitude: -117.56 },
  }
  const full = '1 Test Way, Corona, CA 92882'
  const counted = [
    bill(true, 'nem2'),
    { type: 'address', address: full, found },
    count(18),
  ].reduce(reduceDraft, emptyDraft())
  assert.deepEqual(counted.center, found.center)
  // Google writes the same home differently, so its panels stay.
  const again = { type: 'address', address: '1 Test Wy, Corona, CA 92882-1234' }
  assert.deepEqual(
    reduceDraft(counted, again).panelEstimate,
    confirmedCount(18),
  )
  const moved = reduceDraft(counted, {
    type: 'address',
    address: '2 Other St, Corona, CA 92882',
  })
  assert.equal(moved.panelEstimate, null)
  assert.equal(moved.center, null)
  assert.equal(moved.placeId, null)

  // Google's location expires after 30 days. The rest of the draft stays.
  const storage = new Map()
  const browser = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  }
  saveDraft(browser, counted)
  const day = 24 * 60 * 60 * 1000
  assert.deepEqual(
    loadDraft(browser, Date.now() + 29 * day).center,
    found.center,
  )
  const later = loadDraft(browser, Date.now() + 31 * day)
  assert.equal(later.center, null)
  assert.equal(later.placeId, 'place')
  assert.deepEqual(later.panelEstimate, confirmedCount(18))
})

test('A saved estimate opens the report without confirming the count', () => {
  const estimated = { count: 23, status: 'estimated', source: 'user' }
  const draft = reduceDraft(emptyDraft(), {
    type: 'open',
    home: {
      id: crypto.randomUUID(),
      address: confirm.address,
      revision: 2,
      bills: [bill(true, 'nem2').bill],
      answers: {
        hasPanels: 'yes',
        panelEstimate: estimated,
        habits: { ...emptyDraft().habits, ev: 'no', battery: false },
      },
    },
  })
  assert.equal(nextStep(draft), 'summary')
  assert.deepEqual(draft.panelEstimate, estimated)
  assert.deepEqual(
    reduceDraft(draft, count(24)).panelEstimate,
    confirmedCount(24),
  )
  assert.equal(
    reduceDraft(draft, { ...confirm, address: '2 Other Street' }).panelEstimate,
    null,
  )
})

test('A roof’s shape is kept for 30 days and belongs to one roof', () => {
  const planes = [{ tilt: 22, direction: 190, share: 1 }]
  const center = { latitude: 33.87, longitude: -117.56 }
  const before = {
    ...emptyDraft(),
    bill: parseBill(textOf('nem2')),
    address: '1 Test St, Corona, CA 92882',
    center,
    locatedAt: new Date().toISOString(),
  }
  const known = reduceDraft(before, { type: 'planes', planes })
  assert.deepEqual(known.roof.planes, planes)
  // It isn't an answer, so the account has nothing new to save.
  assert.equal(known.savedAt, before.savedAt)
  // Google having none is remembered too, so we don't ask again.
  const none = reduceDraft(before, { type: 'planes', planes: null })
  assert.equal(none.roof.planes, null)
  assert.equal(reduceDraft(known, { type: 'roof', center }).roof, null)
  const other = { type: 'address', address: '9 Other St, Corona, CA 92882' }
  assert.equal(reduceDraft(known, other).roof, null)

  const values = new Map()
  const browser = {
    getItem: (name) => values.get(name) ?? null,
    setItem: (name, value) => values.set(name, value),
    removeItem: (name) => values.delete(name),
  }
  const estimate = { count: 23, status: 'estimated', source: 'google' }
  saveDraft(browser, { ...known, panelEstimate: estimate })
  const day = 24 * 60 * 60 * 1000
  assert.deepEqual(
    loadDraft(browser, Date.now() + 29 * day).roof.planes,
    planes,
  )
  assert.deepEqual(loadDraft(browser).panelEstimate, estimate)
  const expired = loadDraft(browser, Date.parse(known.roof.readAt) + 30 * day)
  assert.equal(expired.roof, null)
  assert.equal(expired.panelEstimate, null)
  assert.equal(loadDraft(browser).panelEstimate, null)
  assert.equal(loadDraft(browser).roof, null)
})
