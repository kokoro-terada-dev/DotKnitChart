import test from 'node:test'
import assert from 'node:assert/strict'
import { parseDimension } from '../src/dimensions.ts'
test('dimension input accepts replacement and validates only on commit', () => {
  assert.equal(parseDimension('50',70),50)
  assert.equal(parseDimension('',70),70)
  assert.equal(parseDimension('0050',70),50)
  assert.equal(parseDimension('0',70),1)
  assert.equal(parseDimension('999',70),500)
  assert.equal(parseDimension('invalid',70),70)
})
