import assert from 'node:assert/strict'
import test from 'node:test'
import { monthRows, priceLines, runs } from './history.ts'
import { billOf } from './samples.mjs'

const july = billOf('noSolar')
const monthly = (month, changes) => ({
  ...july,
  startsOn: `2026-${month}-01`,
  endsOn: `2026-${month}-28`,
  ...changes,
})

test('A month without a bill is a gap in every chart', () => {
  const rows = monthRows([monthly('07'), monthly('09'), monthly('10')])
  assert.deepEqual(
    rows.map(({ month, added }) => [month, added]),
    [
      ['2026-07', true],
      ['2026-08', false],
      ['2026-09', true],
      ['2026-10', true],
    ],
  )
  const lines = runs(rows.map(({ bought }) => bought))
  assert.deepEqual(
    lines.map((line) => line.map(({ at }) => at)),
    [[0], [2, 3]],
  )
})

test('A missing value is a gap in its own chart only', () => {
  const rows = monthRows([
    monthly('07'),
    monthly('08', { monthCost: undefined }),
    monthly('09'),
  ])
  assert.ok(rows[1].added)
  assert.equal(runs(rows.map(({ cost }) => cost)).length, 2)
  assert.equal(runs(rows.map(({ bought }) => bought)).length, 1)
})

test('Months continue across a new year', () => {
  const rows = monthRows([
    monthly('11'),
    { ...july, startsOn: '2027-01-01', endsOn: '2027-01-30' },
  ])
  assert.deepEqual(
    rows.map(({ month }) => month),
    ['2026-11', '2026-12', '2027-01'],
  )
  assert.deepEqual(monthRows([]), [])
})

test('Prices keep seasons apart and leave gaps', () => {
  const winter = billOf('nem2')
  const { months, lines } = priceLines([
    monthly('07'),
    monthly('08', {
      periods: july.periods.map((row) =>
        row.period === 'on-peak' ? { ...row, generation: undefined } : row,
      ),
    }),
    monthly('09'),
    winter,
  ])
  assert.equal(months.length, 4)
  const line = (season, period) =>
    lines.find((each) => each.season === season && each.period === period)
  assert.equal(runs(line('summer', 'on-peak').prices).length, 2)
  assert.equal(runs(line('summer', 'off-peak').prices).length, 1)
  assert.equal(line('summer', 'super-off-peak'), undefined)
  assert.equal(line('winter', 'mid-peak').prices[0], undefined)
  assert.ok(line('winter', 'mid-peak').prices[3] > 0)
})
