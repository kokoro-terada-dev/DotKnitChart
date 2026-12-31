import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { backgroundMask, centeredSquare, moveSquare, paintMask, resizeSquare, type Square } from './imagePrep'

type Mode = 'square' | 'stretch' | 'original'
type Brush = 'sample' | 'remove' | 'restore'
type Point = { x: number; y: number }
function rgb(hex: string): [number,number,number] {
  return [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)) as [number,number,number]
}
function hex(r: number,g: number,b: number) {
  return '#' + [r,g,b].map(n => n.toString(16).padStart(2,'0')).join('')
}
function point(e: PointerEvent<HTMLCanvasElement>): Point {
  const rect=e.currentTarget.getBoundingClientRect()
  return { x: Math.max(0,Math.min(e.currentTarget.width-1,(e.clientX-rect.left)*e.currentTarget.width/rect.width)),
    y: Math.max(0,Math.min(e.currentTarget.height-1,(e.clientY-rect.top)*e.currentTarget.height/rect.height)) }
}
export function ImagePreparation({ image, background, onApply, onCancel }: {
  image: HTMLImageElement; background: string; onApply: (canvas: HTMLCanvasElement, color: string) => void; onCancel: () => void
}) {
  // Bound working buffers for mobile devices. Coordinates use this working image.
  const base = useMemo(() => {
    const scale=Math.min(1,1280/Math.max(image.naturalWidth,image.naturalHeight))
    const c=document.createElement('canvas')
    c.width=Math.max(1,Math.round(image.naturalWidth*scale)); c.height=Math.max(1,Math.round(image.naturalHeight*scale))
    c.getContext('2d')!.drawImage(image,0,0,c.width,c.height)
    return c
  }, [image])
  const [mode,setMode] = useState<Mode>('square')
  const [square,setSquare] = useState<Square>(() => centeredSquare(base.width,base.height))
  const [output,setOutput] = useState<HTMLCanvasElement | null>(null)
  const [key,setKey] = useState('#ffffff')
  const [tolerance,setTolerance] = useState(25)
  const deferredTolerance=useDeferredValue(tolerance)
  const [connected,setConnected] = useState(true)
  const [remove,setRemove] = useState(true)
  const [color,setColor] = useState(background)
  const [brush,setBrush] = useState<Brush>('sample')
  const [radius,setRadius] = useState(16)
  const [revision,setRevision] = useState(0)
  const canvasRef=useRef<HTMLCanvasElement>(null)
  const drag=useRef<{ kind: 'move' | 'resize' | 'paint'; point: Point; square: Square } | null>(null)
  const overrides=useRef<Int8Array>(new Int8Array())
  const pixels=useMemo(() => output?.getContext('2d', { willReadFrequently: true })?.getImageData(0,0,output.width,output.height).data ?? null,[output])
  const autoMask=useMemo(() => output && pixels && remove
    ? backgroundMask(pixels,output.width,output.height,rgb(key),deferredTolerance,connected) : null,
    [output,pixels,remove,key,deferredTolerance,connected])
  function transparentPixels() {
    if (!pixels || !output) return null
    const data=new Uint8ClampedArray(pixels)
    for (let p=0; p<output.width*output.height; p++) {
      const erased=overrides.current[p] === -1 ? !!autoMask?.[p] : overrides.current[p] === 1
      if (erased) data[p*4+3]=0
    }
    return new ImageData(data,output.width,output.height)
  }
  useLayoutEffect(() => {
    const canvas=canvasRef.current, ctx=canvas?.getContext('2d')
    if (!canvas || !ctx) return
    if (!output) {
      canvas.width=base.width; canvas.height=base.height
      ctx.drawImage(base,0,0)
      if (mode === 'square') {
        ctx.fillStyle='rgba(20,25,35,.48)'
        ctx.beginPath(); ctx.rect(0,0,base.width,base.height); ctx.rect(square.x,square.y,square.size,square.size); ctx.fill('evenodd')
        ctx.strokeStyle='#fff4db'; ctx.lineWidth=Math.max(2,base.width/250)
        ctx.strokeRect(square.x,square.y,square.size,square.size)
        const s=Math.max(12,base.width/35)
        ctx.fillStyle='#fff4db'; ctx.fillRect(square.x+square.size-s/2,square.y+square.size-s/2,s,s)
      }
      return
    }
    const image=transparentPixels()
    if (!image) return
    if (canvas.width !== output.width || canvas.height !== output.height) { canvas.width=output.width; canvas.height=output.height }
    ctx.putImageData(image,0,0)
    ctx.globalCompositeOperation='destination-over'; ctx.fillStyle=color; ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.globalCompositeOperation='source-over'
  }, [base,mode,square,output,pixels,autoMask,color,revision])
  function prepareOutput() {
    const c=document.createElement('canvas')
    const side=Math.max(1,Math.min(768,Math.round(square.size)))
    if (mode === 'square' || mode === 'stretch') {
      const length=mode === 'square' ? side : Math.min(768,Math.max(base.width,base.height))
      c.width=length; c.height=length
    }
    else {
      const scale=Math.min(1,768/Math.max(base.width,base.height))
      c.width=Math.max(1,Math.round(base.width*scale)); c.height=Math.max(1,Math.round(base.height*scale))
    }
    const ctx=c.getContext('2d',{ willReadFrequently: true })!
    if (mode === 'square') ctx.drawImage(base,square.x,square.y,square.size,square.size,0,0,c.width,c.height)
    else ctx.drawImage(base,0,0,c.width,c.height)
    const first=ctx.getImageData(0,0,1,1).data
    setKey(hex(first[0],first[1],first[2]))
    overrides.current=new Int8Array(c.width*c.height).fill(-1)
    setOutput(c); setBrush('sample'); setRevision(r => r+1)
  }
  function down(e: PointerEvent<HTMLCanvasElement>) {
    const p=point(e)
    if (!output) {
      if (mode !== 'square') return
      const handleX=square.x+square.size, handleY=square.y+square.size
      const hit=Math.max(15,base.width/18)
      const resize=Math.hypot(p.x-handleX,p.y-handleY)<hit
      let next=square
      if (!resize && (p.x<square.x || p.x>handleX || p.y<square.y || p.y>handleY)) {
        next=moveSquare(square,p.x-square.size/2,p.y-square.size/2,base.width,base.height); setSquare(next)
      }
      drag.current={ kind: resize ? 'resize' : 'move', point:p, square:next }
    } else if (brush === 'sample') {
      const i=(Math.floor(p.y)*output.width+Math.floor(p.x))*4
      if (pixels) { setKey(hex(pixels[i],pixels[i+1],pixels[i+2])); setRemove(true) }
      return
    } else {
      drag.current={ kind:'paint',point:p,square }
      paintMask(overrides.current,output.width,output.height,p,p,radius,brush === 'remove' ? 1 : 0)
      setRevision(r => r+1)
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const d=drag.current
    if (!d) return
    const p=point(e), dx=p.x-d.point.x, dy=p.y-d.point.y
    if (d.kind === 'move') setSquare(moveSquare(d.square,d.square.x+dx,d.square.y+dy,base.width,base.height))
    else if (d.kind === 'resize') setSquare(resizeSquare(d.square,d.square.size+(Math.abs(dx)>Math.abs(dy) ? dx : dy),base.width,base.height))
    else if (output) {
      paintMask(overrides.current,output.width,output.height,d.point,p,radius,brush === 'remove' ? 1 : 0)
      d.point=p; setRevision(r => r+1)
    }
  }
  function apply() {
    const data=transparentPixels()
    if (!data || !output) return
    const c=document.createElement('canvas'); c.width=output.width; c.height=output.height
    c.getContext('2d')!.putImageData(data,0,0); onApply(c,color)
  }
  return <section className="panel secondary prep">
    <h2>画像の切り抜き・背景調整</h2>
    {!output ? <>
      <label>画像の形<select value={mode} onChange={e => setMode(e.target.value as Mode)}>
        <option value="square">正方形に切り抜く</option><option value="stretch">正方形に引き伸ばす</option><option value="original">元の比率のまま</option>
      </select></label>
      {mode === 'square' && <p>枠の中をドラッグして移動します。右下の四角で大きさを調整できます。</p>}
    </> : <>
      <label className="check"><input type="checkbox" checked={remove} onChange={e => setRemove(e.target.checked)}/> 指定色を背景として除去</label>
      <label>除去する色<input type="color" value={key} onChange={e => setKey(e.target.value)}/></label>
      <label>色の許容範囲 {tolerance}<input type="range" min="0" max="100" value={tolerance} onChange={e => setTolerance(Number(e.target.value))}/></label>
      <label className="check"><input type="checkbox" checked={connected} onChange={e => setConnected(e.target.checked)}/> 画像の外周につながる色だけ除去</label>
      <label>置き換える背景色<input type="color" value={color} onChange={e => setColor(e.target.value)}/></label>
      <label>操作<select value={brush} onChange={e => setBrush(e.target.value as Brush)}>
        <option value="sample">画像をタップして除去色を選ぶ</option><option value="remove">ブラシで消す</option><option value="restore">ブラシで戻す</option>
      </select></label>
      {brush !== 'sample' && <label>ブラシの大きさ {radius}<input type="range" min="2" max="80" value={radius} onChange={e => setRadius(Number(e.target.value))}/></label>}
      <button onClick={() => { overrides.current.fill(-1); setRevision(r => r+1) }}>手動修正をリセット</button>
    </>}
    <canvas ref={canvasRef} className="prep-canvas" aria-label="画像の切り抜きと背景調整"
      onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current=null }} onPointerCancel={() => { drag.current=null }}/>
    {!output && mode === 'square' && <label>切り抜きサイズ<input type="range" min="1" max={Math.min(base.width,base.height)} value={Math.round(square.size)}
      onChange={e => {
        const size=Number(e.target.value)
        const moved=moveSquare({ ...square,size },square.x+(square.size-size)/2,square.y+(square.size-size)/2,base.width,base.height)
        setSquare(moved)
      }}/></label>}
    {output ? <div className="action-pair"><button onClick={() => setOutput(null)}>範囲を戻す</button><button onClick={apply}>調整を適用</button></div>
      : <button onClick={prepareOutput}>背景調整へ</button>}
    <button onClick={onCancel}>キャンセル</button>
  </section>
}
