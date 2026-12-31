import test from 'node:test'
import assert from 'node:assert/strict'
import { frameFromFill, readableInk } from '../src/colors.ts'
test('frame follows fill and text adapts to light and dark colors', () => {
  assert.equal(frameFromFill('#fff4db'),'#7a7569')
  assert.equal(frameFromFill('#000000'),'#000000')
  assert.equal(readableInk('#fff4db'),'#354477')
  assert.equal(readableInk('#101020'),'#faf4e7')
})
