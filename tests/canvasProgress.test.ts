import test from 'node:test'
import assert from 'node:assert/strict'
import { createChart } from '../src/model.ts'
import { progressRegions } from '../src/canvasProgress.ts'
test('one stitch updates only the cursor area in either direction', () => {
  const c = createChart('test',3,10)
  assert.deepEqual(progressRegions(c,0,1),[{ row:0, firstCol:0, lastCol:1 }])
  assert.deepEqual(progressRegions(c,1,0),[{ row:0, firstCol:0, lastCol:1 }])
  assert.deepEqual(progressRegions(c,10,11),[{ row:1, firstCol:8, lastCol:9 }])
  assert.deepEqual(progressRegions(c,5,5),[])
})
test('row transitions and completion restore old and new outlines', () => {
  const c = createChart('test',3,10)
  const sort = (a: ReturnType<typeof progressRegions>) => a.sort((x,y) => x.row-y.row)
  const expected = [{ row:0, firstCol:0, lastCol:9 },{ row:1, firstCol:0, lastCol:9 }]
  assert.deepEqual(sort(progressRegions(c,9,10)),expected)
  assert.deepEqual(sort(progressRegions(c,10,9)),expected)
  assert.deepEqual(progressRegions(c,29,30),[{ row:2, firstCol:0, lastCol:9 }])
  c.mode = 'round'; c.start = 'left'
  assert.deepEqual(progressRegions(c,10,11),[{ row:1, firstCol:8, lastCol:9 }])
})
