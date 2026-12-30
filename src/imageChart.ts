import { createChart, type Chart } from './model.ts'

type RGB = [number, number, number]
function distance(a: RGB, b: RGB) {
  return (a[0]-b[0])**2 + (a[1]-b[1])**2 + (a[2]-b[2])**2
}
function hex(rgb: RGB) {
  return '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')
}
// Quantize an opaque RGBA image in reading order using deterministic k-means.
export function quantize(pixels: Uint8ClampedArray, width: number, height: number, colors: number, name: string): Chart {
  if (width < 1 || height < 1 || pixels.length !== width*height*4) throw Error('Invalid image size')
  const points: RGB[] = []
  for (let i=0; i<pixels.length; i+=4) {
    const alpha = pixels[i+3]/255
    points.push([0,1,2].map(k => Math.round(pixels[i+k]*alpha + 255*(1-alpha))) as RGB)
  }
  const unique = [...new Map(points.map(p => [hex(p),p])).values()]
  const k = Math.max(1, Math.min(Math.floor(colors), unique.length, 16))
  // Start with well-separated colors, keeping the most common color first.
  const centers: RGB[] = [points[0].slice() as RGB]
  while (centers.length < k) {
    let best = unique[0], farthest = -1
    for (const p of unique) {
      const d = Math.min(...centers.map(c => distance(p,c)))
      if (d > farthest) { farthest = d; best = p }
    }
    centers.push(best.slice() as RGB)
  }
  const assignments = new Uint8Array(points.length)
  for (let iteration=0; iteration<16; iteration++) {
    const sums = Array.from({ length: k }, () => [0,0,0,0])
    for (let i=0; i<points.length; i++) {
      let best = 0, d = Infinity
      for (let j=0; j<k; j++) {
        const next = distance(points[i],centers[j])
        if (next < d) { d = next; best = j }
      }
      assignments[i] = best
      for (let channel=0; channel<3; channel++) sums[best][channel] += points[i][channel]
      sums[best][3]++
    }
    let change = 0
    for (let j=0; j<k; j++) if (sums[j][3]) {
      const next = sums[j].slice(0,3).map(v => v/sums[j][3]) as RGB
      change += distance(next, centers[j]); centers[j] = next
    }
    if (change < .5) break
  }
  // Assign once more using the final centers and discard unused colors.
  const counts = Array(k).fill(0) as number[]
  for (let i=0; i<points.length; i++) {
    let best=0, d=Infinity
    for (let j=0; j<k; j++) {
      const next=distance(points[i],centers[j])
      if (next < d) { d=next; best=j }
    }
    assignments[i]=best; counts[best]++
  }
  const order = centers.map((_,i) => i).filter(i => counts[i]).sort((a,b) => counts[b]-counts[a])
  const remap = new Map(order.map((old,i) => [old,i]))
  const chart = createChart(name.trim() || '画像チャート', height, width)
  chart.palette = order.map((old,i) => ({ name: 'COLOR '+(i+1), color: hex(centers[old]) }))
  chart.cells = Array.from({ length: height }, (_,row) =>
    Array.from({ length: width }, (_,col) => remap.get(assignments[(height-1-row)*width+col])!))
  return chart
}

export type ImageSettings = {
  rows: number; cols: number; colors: number; fit: 'contain' | 'cover';
  zoom: number; panX: number; panY: number; stitchRatio: number; background: string
}
export function renderImage(image: HTMLImageElement, settings: ImageSettings): Uint8ClampedArray {
  const { rows, cols, fit, zoom, panX, panY, stitchRatio, background } = settings
  const canvas = document.createElement('canvas')
  canvas.width = cols; canvas.height = rows
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw Error('Canvasを利用できません')
  ctx.fillStyle = background; ctx.fillRect(0,0,cols,rows)
  // Work in physical stitch proportions, then map back to chart coordinates.
  const targetWidth = cols*stitchRatio
  const scale = (fit === 'cover' ? Math.max : Math.min)(targetWidth/image.naturalWidth, rows/image.naturalHeight) * zoom
  const w = image.naturalWidth*scale/stitchRatio, h = image.naturalHeight*scale
  const x = (cols-w)/2 + panX/100*Math.abs(cols-w)/2
  const y = (rows-h)/2 + panY/100*Math.abs(rows-h)/2
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image,x,y,w,h)
  return ctx.getImageData(0,0,cols,rows).data
}
