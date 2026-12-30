import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, createChart, direction, isChart, location, runLength, undo } from '../src/model.ts'
function fixture() {
  const c = createChart('test', 2, 4)
  c.cells = [[0,0,1,1],[1,0,0,0]]
  return c
}
test('flat direction alternates and chart coordinates stay fixed', () => {
  const c = fixture()
  assert.equal(direction(c,0),'right'); assert.equal(direction(c,1),'left')
  assert.equal(location(c,4).col,3); assert.equal(location(c,4).color,0)
  c.mode='round'
  assert.equal(direction(c,1),'right'); assert.equal(location(c,4).col,0)
})
test('runs stop at color and row boundaries', () => {
  const c = fixture()
  assert.equal(runLength(c),2)
  assert.equal(advance(c,3),c)
  const d=advance(c,2)
  assert.equal(runLength(d),2)
  const e=advance(d,2)
  assert.equal(location(e).row,1); assert.equal(runLength(e),3)
  assert.equal(undo(e).position,2)
  const f=advance(advance(e,3),1)
  assert.equal(location(f).done,true); assert.equal(runLength(f),0); assert.equal(advance(f,1),f)
  assert.equal(undo(f).position,7)
})
test('backup validation rejects malformed data', () => {
  const c=fixture()
  assert.equal(isChart(c),true)
  assert.equal(isChart({...c, cells:[[0]]}),false)
  assert.equal(isChart({...c, position:9}),false)
  assert.equal(isChart({...c, palette:[{name:'bad',color:'red'}]}),false)
  assert.equal(isChart({...c, history:[1,0], position:2}),false)
})
