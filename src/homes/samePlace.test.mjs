import assert from 'node:assert/strict'
import test from 'node:test'
import { samePlace } from './samePlace.ts'

test('One home is recognized however its address is written', () => {
  const home = '24601 Test Ave, Murrieta, CA 92562'
  for (const same of [
    '24601 TEST AVE MURRIETA CA 92562',
    '24601 Test Avenue, Murrieta, CA 92562-1234',
    '24601 N. Test Ave, Murrieta, CA 92562',
  ])
    assert.ok(samePlace(home, same), same)
  for (const other of [
    '24603 Test Ave, Murrieta, CA 92562',
    '24601 Oak Ave, Murrieta, CA 92562',
    '24601 Test Ave, Temecula, CA 92590',
    '24601 Test Ave Apt 2, Murrieta, CA 92562',
    '24601 Test Ave',
  ])
    assert.ok(!samePlace(home, other), other)
  assert.ok(
    samePlace(
      '1 Oak St #4, Irvine, CA 92612',
      '1 OAK ST UNIT 4 IRVINE CA 92612',
    ),
  )
  assert.ok(
    !samePlace(
      '1 Oak St #4, Irvine, CA 92612',
      '1 Oak St #5, Irvine, CA 92612',
    ),
  )
})
