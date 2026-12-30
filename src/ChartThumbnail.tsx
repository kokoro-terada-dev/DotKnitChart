import { useLayoutEffect, useRef } from 'react'
import { type Chart } from './model'

export function ChartThumbnail({ chart }: { chart: Chart }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const scale = Math.min(1,96/chart.cols,72/chart.rows)
    const width = Math.max(1,Math.round(chart.cols*scale))
    const height = Math.max(1,Math.round(chart.rows*scale))
    canvas.width = width; canvas.height = height
    const colors = chart.palette.map(p => [
      parseInt(p.color.slice(1,3),16), parseInt(p.color.slice(3,5),16), parseInt(p.color.slice(5,7),16)
    ])
    const image = ctx.createImageData(width,height)
    for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
      const row = chart.rows-1-Math.min(chart.rows-1,Math.floor((y+.5)*chart.rows/height))
      const col = Math.min(chart.cols-1,Math.floor((x+.5)*chart.cols/width))
      const color = colors[chart.cells[row][col]]
      const i = (y*width+x)*4
      image.data[i] = color[0]; image.data[i+1] = color[1]; image.data[i+2] = color[2]; image.data[i+3] = 255
    }
    ctx.putImageData(image,0,0)
  }, [chart.cells,chart.palette,chart.rows,chart.cols])
  return <span className="thumbnail"><canvas ref={ref} aria-hidden="true"/></span>
}
