import test from 'node:test'
import assert from 'node:assert/strict'
import { backgroundMask, centeredSquare, moveSquare, paintMask, resizeSquare } from '../src/imagePrep.ts'
import { quantizeWithBackground } from '../src/imageChart.ts'

test('square stays within the image', () => {
  const s=centeredSquare(100,60)
  assert.deepEqual(s,{ x:20,y:0,size:60 })
  assert.deepEqual(moveSquare(s,100,-10,100,60),{ x:40,y:0,size:60 })
  assert.equal(resizeSquare(s,90,100,60).size,60)
})
test('connected removal protects enclosed pixels and brush overrides can be painted', () => {
  const data=new Uint8ClampedArray(3*3*4)
  for (let i=0;i<9;i++) data.set([255,255,255,255],i*4)
  for (const i of [1,3,5,7]) data.set([0,0,0,255],i*4)
  const mask=backgroundMask(data,3,3,[255,255,255],0,true)
  assert.equal(mask[0],1); assert.equal(mask[4],0)
  assert.equal(backgroundMask(data,3,3,[255,255,255],0,false)[4],1)
  const overrides=new Int8Array(9).fill(-1)
  paintMask(overrides,3,3,{ x:1,y:1 },{ x:1,y:1 },1,1)
  assert.equal(overrides[4],1)
})
test('background is retained as a separate yarn color', () => {
  const pixels=new Uint8ClampedArray([255,244,219,255, 255,0,0,255, 255,244,219,255, 0,0,255,255])
  const c=quantizeWithBackground(pixels,2,2,3,'test','#fff4db')
  assert.equal(c.palette[0].color,'#fff4db')
  assert.equal(c.cells[1][0],0); assert.equal(c.cells[0][0],0)
  assert.notEqual(c.cells[1][1],0)
})
