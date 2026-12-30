import test from 'node:test'
import assert from 'node:assert/strict'
import { quantize } from '../src/imageChart.ts'
import { isChart } from '../src/model.ts'
test('image colors are quantized and rows follow chart coordinates', () => {
  const pixels = new Uint8ClampedArray([
    255,0,0,255, 255,0,0,255,
    0,0,255,255, 0,0,255,255
  ])
  const c = quantize(pixels,2,2,2,'test')
  assert.equal(isChart(c),true)
  assert.equal(c.palette.length,2)
  assert.equal(c.palette[c.cells[0][0]].color,'#0000ff')
  assert.equal(c.palette[c.cells[1][0]].color,'#ff0000')
})
test('transparent pixels use white and unused colors are removed', () => {
  const c = quantize(new Uint8ClampedArray([0,0,0,0, 10,20,30,0]),2,1,8,'test')
  assert.equal(c.palette.length,1)
  assert.equal(c.palette[0].color,'#ffffff')
  assert.throws(() => quantize(new Uint8ClampedArray(2),1,1,2,'test'))
})
