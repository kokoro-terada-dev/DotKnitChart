import { direction, type Chart } from './model.ts'

export type DirtyRow = { row: number; firstCol: number; lastCol: number }

// Include changed stitches and the old/new cursor. A row change also moves
// the full-width row outline. Coordinates remain in chart space.
export function progressRegions(c: Chart, previous: number, next: number): DirtyRow[] {
  if (previous === next) return []
  const regions = new Map<number, DirtyRow>()
  const add = (row: number, a: number, b: number) => {
    if (row < 0 || row >= c.rows) return
    const old = regions.get(row)
    regions.set(row, { row, firstCol: Math.min(a,b,old?.firstCol ?? Infinity), lastCol: Math.max(a,b,old?.lastCol ?? -1) })
  }
  const col = (row: number, stitch: number) => direction(c,row) === 'right' ? stitch : c.cols-1-stitch
  const lo = Math.min(previous,next), hi = Math.max(previous,next)
  for (let row=Math.floor(lo/c.cols); row <= Math.floor((hi-1)/c.cols); row++) {
    const first = Math.max(0,lo-row*c.cols)
    const last = Math.min(c.cols-1,hi-1-row*c.cols)
    add(row,col(row,first),col(row,last))
  }
  const oldRow = Math.floor(previous/c.cols), newRow = Math.floor(next/c.cols)
  for (const pos of [previous,next]) {
    const row = Math.floor(pos/c.cols)
    if (row >= c.rows) continue
    if (oldRow !== newRow) add(row,0,c.cols-1)
    else { const x = col(row,pos%c.cols); add(row,x,x) }
  }
  return [...regions.values()]
}
