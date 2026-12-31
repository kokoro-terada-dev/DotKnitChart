import { useEffect, useState } from 'react'
import { type Chart } from './model'
import { type ImageSettings, imageSize, renderImage } from './imageChart'
import { ChartCanvas } from './ChartCanvas'
import { parseDimension } from './dimensions'
import { ImagePreparation } from './ImagePreparation'

const defaults: ImageSettings = { cols: 70, rows: 50, colors: 4, fit: 'contain', zoom: 1, panX: 0, panY: 0, stitchRatio: 1, background: '#f6efdc' }
const bounded = (n: number, min: number, max: number) => Math.max(min,Math.min(max,Math.round(n)))
function DimensionInput({ value, onCommit }: { value: number; onCommit: (value: number) => void }) {
  const [text, setText] = useState(String(value))
  useEffect(() => { setText(String(value)) }, [value])
  function commit() {
    const next = parseDimension(text,value)
    setText(String(next))
    if (next !== value) onCommit(next)
  }
  return <input type="text" inputMode="numeric" pattern="[0-9]*" value={text}
    onChange={e => setText(e.target.value.replace(/[^0-9]/g,''))}
    onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}/>
}
export function ImageWizard({ onEdit, onCancel }: { onEdit: (chart: Chart) => void; onCancel: () => void }) {
  const [settings, setSettings] = useState(defaults)
  const [source, setSource] = useState<{ image: HTMLImageElement; url: string; name: string } | null>(null)
  const [locked, setLocked] = useState(true)
  const [result, setResult] = useState<Chart | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [prepared, setPrepared] = useState<HTMLCanvasElement | null>(null)
  const [preparing, setPreparing] = useState(false)
  useEffect(() => {
    if (!file) return
    let live = true
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      if (!live) return
      if (!image.naturalWidth || !image.naturalHeight) { setError('画像サイズが無効です。'); return }
      const title = file.name.replace(/\.[^.]+$/, '') || '画像チャート'
      setName(title.slice(0,80)); setSource({ image, url, name: title })
      setSettings(s => ({ ...s, rows: bounded(s.cols*image.naturalHeight/image.naturalWidth*s.stitchRatio,1,500), zoom: 1, panX: 0, panY: 0 }))
      setError('')
    }
    image.onerror = () => { if (live) setError('この画像を読み込めませんでした。PNG、JPEG、WebP などを選択してください。') }
    image.src = url
    return () => { live = false; URL.revokeObjectURL(url) }
  }, [file])
  useEffect(() => {
    if (!source) return
    let live = true
    let worker: Worker | undefined
    const timer = window.setTimeout(() => {
      try {
        const pixels = renderImage(prepared ?? source.image, settings)
        worker = new Worker(new URL('./imageWorker.ts', import.meta.url), { type: 'module' })
        worker.onmessage = (e: MessageEvent<{ chart?: Chart; error?: string }>) => {
          if (!live) return
          if (e.data.chart) setResult(e.data.chart)
          else setError(e.data.error || '画像を変換できませんでした。')
          setBusy(false); worker?.terminate()
        }
        worker.onerror = () => { if (live) { setError('画像を変換できませんでした。'); setBusy(false) }; worker?.terminate() }
        worker.postMessage({ pixels, cols: settings.cols, rows: settings.rows, colors: settings.colors,
          name: source.name, background: prepared ? settings.background : undefined }, [pixels.buffer])
      } catch {
        if (live) { setError('画像を変換できませんでした。'); setBusy(false) }
      }
    }, 180)
    return () => { live = false; clearTimeout(timer); worker?.terminate() }
  }, [source, prepared, settings])
  function change(next: ImageSettings) {
    setBusy(true); setResult(null); setError(''); setSettings(next)
  }
  function dimensions(axis: 'cols' | 'rows', value: number) {
    const next = { ...settings, [axis]: bounded(value,1,500) }
    if (locked && source) {
      const size = imageSize(prepared ?? source.image)
      const ratio = size.width/size.height
      if (axis === 'cols') next.rows = bounded(next.cols*next.stitchRatio/ratio,1,500)
      else next.cols = bounded(next.rows*ratio/next.stitchRatio,1,500)
    }
    change(next)
  }
  function ratioChange(stitchRatio: number) {
    const next = { ...settings, stitchRatio }
    if (locked && source) {
      const size = imageSize(prepared ?? source.image)
      next.rows = bounded(next.cols*stitchRatio*size.height/size.width,1,500)
    }
    change(next)
  }
  return <section className="panel secondary image-wizard">
    <h2>画像からチャートを作成</h2>
    <p>画像は端末内で変換されます。元画像は保存・送信されません。</p>
    <label>画像を選択<input type="file" accept="image/*" onChange={e => {
      const f = e.target.files?.[0]
      if (f) { setSource(null); setPrepared(null); setPreparing(false); setResult(null); setBusy(true); setError(''); setFile(f) }
      e.target.value = ''
    }}/></label>
    {error && <p role="alert" className="notice">{error}</p>}
    {source && preparing && <ImagePreparation image={source.image} background={settings.background}
      onCancel={() => setPreparing(false)} onApply={(canvas,color) => {
        setPrepared(canvas); setPreparing(false)
        const next={ ...settings, colors: Math.max(2,settings.colors), background: color, zoom: 1, panX: 0, panY: 0 }
        if (locked) next.rows=bounded(next.cols*next.stitchRatio*canvas.height/canvas.width,1,500)
        change(next)
      }}/>}
    {source && !preparing && <>
      <button onClick={() => setPreparing(true)}>画像の切り抜き・背景調整</button>
      {prepared && <button onClick={() => {
        setPrepared(null)
        const next={ ...settings, zoom: 1, panX: 0, panY: 0 }
        if (locked) next.rows=bounded(next.cols*next.stitchRatio*source.image.naturalHeight/source.image.naturalWidth,1,500)
        change(next)
      }}>元画像に戻す</button>}
      <label>チャート名<input value={name} maxLength={80} onChange={e => setName(e.target.value)}/></label>
      <div className="fields">
        <label>目数（横）<DimensionInput value={settings.cols} onCommit={value => dimensions('cols',value)}/></label>
        <label>段数（縦）<DimensionInput value={settings.rows} onCommit={value => dimensions('rows',value)}/></label>
      </div>
      <label className="check"><input type="checkbox" checked={locked} onChange={e => setLocked(e.target.checked)}/> 元画像の縦横比を維持</label>
      <label>使用色数（最大） {settings.colors} 色<input type="range" min={prepared ? 2 : 1} max="16" value={settings.colors} onChange={e => change({ ...settings, colors: Number(e.target.value) })}/></label>
      <div className="fields">
        <label>配置<select value={settings.fit} onChange={e => change({ ...settings, fit: e.target.value as ImageSettings['fit'] })}><option value="contain">全体を収める</option><option value="cover">枠に合わせて切り抜く</option></select></label>
        <label>背景色<input type="color" value={settings.background} onChange={e => change({ ...settings, background: e.target.value })}/></label>
      </div>
      <label>拡大率 {settings.zoom.toFixed(1)}×<input type="range" min="1" max="4" step=".1" value={settings.zoom} onChange={e => change({ ...settings, zoom: Number(e.target.value) })}/></label>
      <label>横位置<input type="range" min="-100" max="100" value={settings.panX} onChange={e => change({ ...settings, panX: Number(e.target.value) })}/></label>
      <label>縦位置<input type="range" min="-100" max="100" value={settings.panY} onChange={e => change({ ...settings, panY: Number(e.target.value) })}/></label>
      <label>編み目の横幅 / 高さ {settings.stitchRatio.toFixed(1)}<input type="range" min=".5" max="2" step=".1" value={settings.stitchRatio} onChange={e => ratioChange(Number(e.target.value))}/></label>
      <button onClick={() => change({ ...settings, zoom: 1, panX: 0, panY: 0 })}>位置・拡大をリセット</button>
      <div className="compare">
        <figure><figcaption>元画像</figcaption><img src={source.url} alt="選択した元画像"/></figure>
        <figure><figcaption>ドットチャート</figcaption>{result ? <div className="generated-preview"><ChartCanvas chart={result} editing/></div> : <p>{busy ? '変換中…' : 'プレビューなし'}</p>}</figure>
      </div>
      {result && <div className="legend">{result.palette.map(p => <span key={p.name}><i style={{ background: p.color, border: '1px solid #8f91a1' }}/>{p.color}</span>)}</div>}
    </>}
    {!preparing && <button disabled={!result || busy || !name.trim()} onClick={() => { if (result) onEdit({ ...result, name: name.trim() }) }}>糸色・マスを編集して保存へ</button>}
    {!preparing && <button onClick={onCancel}>キャンセル</button>}
  </section>
}
