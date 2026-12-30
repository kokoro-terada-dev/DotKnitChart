export type Yarn = { name: string; color: string }
export type Chart = {
  id: string; name: string; mode: 'flat' | 'round'; start: 'left' | 'right';
  rows: number; cols: number; palette: Yarn[]; cells: number[][];
  position: number; history: number[]; createdAt: string; updatedAt: string
}
export function direction(c: Chart, row: number): 'left' | 'right' {
  return c.mode === 'flat' && row % 2 === 1 ? (c.start === 'left' ? 'right' : 'left') : c.start
}
export function location(c: Chart, position = c.position) {
  const row = Math.floor(position / c.cols)
  const stitch = position % c.cols
  const dir = direction(c, row)
  const col = dir === 'right' ? stitch : c.cols - 1 - stitch
  return { row, stitch, col, dir, done: position >= c.rows * c.cols,
    color: position >= c.rows * c.cols ? 0 : c.cells[row][col] }
}
export function runLength(c: Chart) {
  const here = location(c)
  if (here.done) return 0
  let n = 1
  while (here.stitch + n < c.cols && location(c, c.position + n).color === here.color) n++
  return n
}
export function advance(c: Chart, count: number): Chart {
  const allowed = runLength(c)
  if (!Number.isInteger(count) || count < 1 || count > allowed) return c
  return { ...c, position: c.position + count, history: [...c.history, c.position], updatedAt: new Date().toISOString() }
}
export function undo(c: Chart): Chart {
  if (!c.history.length) return c
  return { ...c, position: c.history[c.history.length - 1], history: c.history.slice(0, -1), updatedAt: new Date().toISOString() }
}
export function createChart(name: string, rows: number, cols: number): Chart {
  const now = new Date().toISOString()
  return { id: crypto.randomUUID(), name, rows, cols, mode: 'flat', start: 'right',
    palette: [{ name: 'IVORY', color: '#f6efdc' }, { name: 'BLUE', color: '#72add3' }],
    cells: Array.from({ length: rows }, () => Array(cols).fill(0) as number[]),
    position: 0, history: [], createdAt: now, updatedAt: now }
}
export function sampleChart(): Chart {
  const c = createChart('FRUIT POUCH', 50, 70)
  // Original pixel-art fruit motif, drawn on the chart grid.
  c.start = 'left'
  const set = (x: number, y: number) => { if (x >= 0 && x < c.cols && y >= 0 && y < c.rows) c.cells[y][x] = 1 }
  for (let y = 0; y < 50; y++) for (let x = 0; x < 70; x++) {
    // cherries and stems
    const cherry = ((x-9)**2+(y-10)**2 < 29) || ((x-20)**2+(y-12)**2 < 30)
    const stem = (y >= 14 && y <= 29 && Math.abs(x-(9+(y-14)*0.15)) < 0.8)
      || (y >= 16 && y <= 29 && Math.abs(x-(20-(y-16)*0.8)) < 0.9)
    const leaf = y > 27 && y < 46 && Math.abs(x-(12+(y-28)*0.56)) < (Math.sin((y-27)/19*Math.PI)*3.1)
    // heart
    const hx = (x-37)/9, hy = (y-33)/9
    const heart = (hx*hx+hy*hy-0.75)**3 - hx*hx*hy**3 < 0 && y > 23
    // strawberry
    const sy = (y-20)/17, sx = (x-59)/9
    const berry = sy > 0 && sy < 1 && Math.abs(sx) < Math.sin(sy*Math.PI*0.82)*0.95
    const crown = y > 34 && y < 40 && Math.abs(x-59) < (40-y)*0.8 && (x+y)%5 < 3
    const seed = berry && (x*3+y*5)%13 < 2
    const star = (Math.abs(x-35) < 1 && Math.abs(y-10)<5) || (Math.abs(y-10)<1 && Math.abs(x-35)<5)
    if ((cherry || stem || leaf || heart || berry || crown || star) && !seed) set(x,y)
  }
  c.position = 24 * 70
  // The first ten stitches in the sample demonstrate the color-run preview.
  ;[0,0,0,1,1,0,1,1,1,1].forEach((color, i) => { c.cells[24][69-i] = color })
  return c
}
export function isChart(value: unknown): value is Chart {
  if (!value || typeof value !== 'object') return false
  const c = value as Chart
  const integer = (n: unknown, min: number, max: number) => Number.isInteger(n) && Number(n) >= min && Number(n) <= max
  return typeof c.id === 'string' && !!c.id && typeof c.name === 'string' && !!c.name.trim() &&
    (c.mode === 'flat' || c.mode === 'round') && (c.start === 'left' || c.start === 'right') &&
    integer(c.rows, 1, 500) && integer(c.cols, 1, 500) &&
    Array.isArray(c.palette) && c.palette.length > 0 && c.palette.length <= 256 &&
    c.palette.every(p => p && typeof p.name === 'string' && /^#[0-9a-f]{6}$/i.test(p.color)) &&
    Array.isArray(c.cells) && c.cells.length === c.rows &&
    c.cells.every(row => Array.isArray(row) && row.length === c.cols && row.every(v => integer(v, 0, c.palette.length-1))) &&
    integer(c.position, 0, c.rows*c.cols) && Array.isArray(c.history) &&
    c.history.every((v, i) => integer(v, 0, c.position) && (i === 0 || v > c.history[i-1])) &&
    typeof c.createdAt === 'string' && typeof c.updatedAt === 'string'
}
