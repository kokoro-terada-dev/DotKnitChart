import { useLayoutEffect, useRef } from 'react'
import { direction, location, type Chart } from './model'
import { progressRegions } from './canvasProgress'
type Props = { chart: Chart; zoom?: number; editing?: boolean; onCell?: (row: number, col: number) => void }
type Cache = {
  base: HTMLCanvasElement; chart: Chart; position: number; editing: boolean;
  width: number; height: number; scaleX: number; scaleY: number
}
const pad = 18

function drawBase(ctx: CanvasRenderingContext2D, c: Chart, size: number, width: number, height: number) {
  ctx.fillStyle = '#fbf6e9'; ctx.fillRect(0,0,width,height)
  for (let row=0; row<c.rows; row++) for (let col=0; col<c.cols; col++) {
    ctx.fillStyle = c.palette[c.cells[row][col]].color
    ctx.fillRect(pad+col*size,pad+(c.rows-1-row)*size,size,size)
  }
  ctx.lineWidth = .65
  for (let col=0; col<=c.cols; col++) {
    ctx.strokeStyle = col%5 === 0 ? '#999b9b' : '#c9c8b8'
    ctx.beginPath(); ctx.moveTo(pad+col*size,pad); ctx.lineTo(pad+col*size,height-pad); ctx.stroke()
  }
  for (let row=0; row<=c.rows; row++) {
    ctx.strokeStyle = row%5 === 0 ? '#999b9b' : '#c9c8b8'
    ctx.beginPath(); ctx.moveTo(pad,pad+row*size); ctx.lineTo(width-pad,pad+row*size); ctx.stroke()
  }
  ctx.fillStyle = '#626578'; ctx.font = '9px "DotGothic16", monospace'; ctx.textAlign = 'center'
  const step = Math.max(1,Math.ceil(13/size/5)*5)
  for (let col=0; col<c.cols; col+=step) ctx.fillText(String(col+1),pad+(col+.5)*size,12)
  ctx.textAlign = 'right'
  for (let row=0; row<c.rows; row+=step) ctx.fillText(String(row+1),pad-3,pad+(c.rows-row-.5)*size+3)
}

// Draw only the progress overlays intersecting the restored area.
function drawOverlay(ctx: CanvasRenderingContext2D, c: Chart, size: number, top: number, bottom: number) {
  const firstRow = Math.max(0,c.rows-1-Math.floor((bottom-pad)/size))
  const lastRow = Math.min(c.rows-1,c.rows-1-Math.floor((top-pad)/size))
  for (let row=firstRow; row<=lastRow; row++) {
    const count = Math.max(0,Math.min(c.cols,c.position-row*c.cols))
    if (!count) continue
    const x = direction(c,row) === 'right' ? 0 : c.cols-count
    ctx.fillStyle = 'rgba(120,133,145,.59)'
    ctx.fillRect(pad+x*size,pad+(c.rows-1-row)*size,count*size,size)
  }
  const current = location(c)
  if (!current.done) {
    const y = pad+(c.rows-1-current.row)*size
    ctx.strokeStyle = '#ce812f'; ctx.lineWidth = Math.max(1.4,size*.12)
    ctx.strokeRect(pad,y,c.cols*size,size)
    ctx.strokeRect(pad+current.col*size,y,size,size)
  }
}

export function ChartCanvas({ chart: c, zoom = 1, editing = false, onCell }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const cache = useRef<Cache | null>(null)
  const size = Math.max(8,Math.min(24,Math.round(560/c.cols))) * zoom
  const width = c.cols*size+pad*2, height = c.rows*size+pad*2
  useLayoutEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = Math.min(window.devicePixelRatio || 1,2,8192/Math.max(width,height),Math.sqrt(8000000/(width*height)))
    const pixelWidth = Math.max(1,Math.round(width*ratio)), pixelHeight = Math.max(1,Math.round(height*ratio))
    let saved = cache.current
    const rebuild = !saved || saved.width !== width || saved.height !== height || saved.editing !== editing ||
      saved.base.width !== pixelWidth || saved.base.height !== pixelHeight ||
      saved.chart.id !== c.id || saved.chart.cells !== c.cells || saved.chart.palette !== c.palette ||
      saved.chart.rows !== c.rows || saved.chart.cols !== c.cols || saved.chart.mode !== c.mode || saved.chart.start !== c.start
    if (rebuild) {
      const base = document.createElement('canvas')
      base.width = pixelWidth; base.height = pixelHeight
      const baseCtx = base.getContext('2d')
      if (!baseCtx) return
      const scaleX = pixelWidth/width, scaleY = pixelHeight/height
      baseCtx.setTransform(scaleX,0,0,scaleY,0,0)
      drawBase(baseCtx,c,size,width,height)
      canvas.width = pixelWidth; canvas.height = pixelHeight
      saved = { base, chart: c, position: c.position, editing, width, height, scaleX, scaleY }
      cache.current = saved
      ctx.drawImage(base,0,0)
      if (!editing) {
        ctx.setTransform(scaleX,0,0,scaleY,0,0)
        drawOverlay(ctx,c,size,0,height)
      }
      return
    }
    if (!saved || editing || saved.position === c.position) return
    const regions = progressRegions(c,saved.position,c.position)
    const { scaleX, scaleY, base } = saved
    // Restore pixel-aligned pieces of the cached grid, then apply the new state.
    for (const region of regions) {
      const margin = Math.max(1.4,size*.12)/2 + 2/Math.min(scaleX,scaleY)
      const x = pad+region.firstCol*size, y = pad+(c.rows-1-region.row)*size
      const x1 = Math.max(0,Math.floor((x-margin)*scaleX))
      const y1 = Math.max(0,Math.floor((y-margin)*scaleY))
      const x2 = Math.min(base.width,Math.ceil((pad+(region.lastCol+1)*size+margin)*scaleX))
      const y2 = Math.min(base.height,Math.ceil((y+size+margin)*scaleY))
      ctx.setTransform(1,0,0,1,0,0)
      ctx.drawImage(base,x1,y1,x2-x1,y2-y1,x1,y1,x2-x1,y2-y1)
      ctx.save()
      ctx.beginPath(); ctx.rect(x1,y1,x2-x1,y2-y1); ctx.clip()
      ctx.setTransform(scaleX,0,0,scaleY,0,0)
      drawOverlay(ctx,c,size,y1/scaleY,y2/scaleY)
      ctx.restore()
    }
    saved.position = c.position
  }, [c,size,width,height,editing])
  return <canvas ref={ref} style={{ width,height,aspectRatio: editing ? undefined : `${c.cols*1.35+4.5} / ${c.rows+4.5}` }}
    className={editing ? 'chart-canvas editable' : 'chart-canvas'} aria-label={editing ? '色を塗るチャート' : '編み目チャート'}
    onClick={onCell ? e => {
      const rect = e.currentTarget.getBoundingClientRect()
      const col = Math.floor(((e.clientX-rect.left)*width/rect.width-pad)/size)
      const y = Math.floor(((e.clientY-rect.top)*height/rect.height-pad)/size)
      if (col >= 0 && col < c.cols && y >= 0 && y < c.rows) onCell(c.rows-1-y,col)
    } : undefined}/>
}
