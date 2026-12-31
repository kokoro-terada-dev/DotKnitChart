export type Square = { x: number; y: number; size: number }
export function centeredSquare(width: number, height: number): Square {
  const size = Math.min(width,height)
  return { x: (width-size)/2, y: (height-size)/2, size }
}
export function moveSquare(s: Square, x: number, y: number, width: number, height: number): Square {
  return { ...s, x: Math.max(0,Math.min(width-s.size,x)), y: Math.max(0,Math.min(height-s.size,y)) }
}
export function resizeSquare(s: Square, size: number, width: number, height: number): Square {
  return { ...s, size: Math.max(1,Math.min(width-s.x,height-s.y,size)) }
}
// Return 1 for background pixels. Connected mode only removes regions
// reachable from the image edges, protecting enclosed areas of similar color.
export function backgroundMask(data: Uint8ClampedArray, width: number, height: number,
  key: [number,number,number], tolerance: number, connected: boolean): Uint8Array {
  const n = width*height, matches = new Uint8Array(n), mask = new Uint8Array(n)
  const limit = tolerance*tolerance*3
  for (let p=0; p<n; p++) {
    const i=p*4
    const d=(data[i]-key[0])**2+(data[i+1]-key[1])**2+(data[i+2]-key[2])**2
    if (data[i+3] < 8 || d <= limit) matches[p]=1
  }
  if (!connected) return matches
  const queue = new Int32Array(n)
  let head=0, tail=0
  const visit = (p: number) => {
    if (p >= 0 && p < n && matches[p] && !mask[p]) { mask[p]=1; queue[tail++]=p }
  }
  for (let x=0; x<width; x++) { visit(x); visit((height-1)*width+x) }
  for (let y=0; y<height; y++) { visit(y*width); visit(y*width+width-1) }
  while (head<tail) {
    const p=queue[head++], x=p%width
    if (x>0) visit(p-1)
    if (x<width-1) visit(p+1)
    visit(p-width); visit(p+width)
  }
  return mask
}
export function paintMask(overrides: Int8Array, width: number, height: number,
  from: { x: number; y: number }, to: { x: number; y: number }, radius: number, value: 0 | 1) {
  const steps = Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/Math.max(1,radius/2)))
  for (let step=0; step<=steps; step++) {
    const x=from.x+(to.x-from.x)*step/steps, y=from.y+(to.y-from.y)*step/steps
    for (let py=Math.max(0,Math.floor(y-radius)); py<Math.min(height,Math.ceil(y+radius)); py++)
      for (let px=Math.max(0,Math.floor(x-radius)); px<Math.min(width,Math.ceil(x+radius)); px++)
        if ((px-x)**2+(py-y)**2 <= radius**2) overrides[py*width+px]=value
  }
}
