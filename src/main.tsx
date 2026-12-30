import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { type Chart, type Yarn, advance, createChart, direction, isChart, location, runLength, sampleChart, undo } from './model'
import { loadCharts, saveChanges } from './storage'
import { ChartCanvas } from './ChartCanvas'
import { ChartThumbnail } from './ChartThumbnail'
import { ImageWizard } from './ImageWizard'
import '@fontsource/vt323/latin-400.css'
import './style.css'

function Bear() {
  return <svg className="bear" viewBox="0 0 48 58" aria-hidden="true">
    <g stroke="#394678" strokeWidth="2.3" strokeLinejoin="round">
      <circle cx="10" cy="10" r="7" fill="#f0cf9f"/><circle cx="36" cy="10" r="7" fill="#f0cf9f"/>
      <ellipse cx="23" cy="20" rx="17" ry="14" fill="#f0cf9f"/>
      <ellipse cx="23" cy="42" rx="14" ry="12" fill="#f0cf9f"/>
      <circle cx="10" cy="49" r="6" fill="#f0cf9f"/><circle cx="36" cy="49" r="6" fill="#f0cf9f"/>
      <circle cx="23" cy="42" r="10" fill="#9bc3e4"/>
      <path d="M16 36l13 13M14 41l11 10M21 33l11 11M19 49l10-13" fill="none" strokeWidth="1.4"/>
      <path d="M31 49q4 7 14 5" fill="none"/>
    </g>
    <g fill="#394678"><circle cx="16" cy="19" r="1.7"/><circle cx="30" cy="19" r="1.7"/><path d="M20 23h6l-3 3z"/></g>
  </svg>
}
function Swatch({ yarn, className = '' }: { yarn: Yarn; className?: string }) {
  return <span className={'swatch '+className} style={{ backgroundColor: yarn.color }} title={yarn.name} />
}
type Screen = 'progress' | 'list' | 'edit' | 'settings' | 'image'
function App() {
  const [charts, setCharts] = useState<Chart[]>([])
  const [active, setActive] = useState('')
  const [ready, setReady] = useState(false)
  const [screen, setScreen] = useState<Screen>('progress')
  const [zoom, setZoom] = useState(1)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<Chart | null>(null)
  const [brush, setBrush] = useState(0)
  const [fromImage, setFromImage] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const chartScroll = useRef<HTMLDivElement>(null)
  const zoomToCursor = useRef(false)
  const editReturn = useRef<'progress' | 'list' | 'image'>('progress')
  const persisted = useRef<{ charts: Chart[]; active: string }>({ charts: [], active: '' })
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  const chart = charts.find(c => c.id === active)
  useLayoutEffect(() => {
    if (!zoomToCursor.current || !chart || !chartScroll.current) return
    zoomToCursor.current = false
    const scroll = chartScroll.current
    const canvas = scroll.querySelector('canvas')
    if (!canvas) return
    const cursor = location(chart,Math.min(chart.position,chart.rows*chart.cols-1))
    const size = Math.max(8,Math.min(24,Math.round(560/chart.cols)))
    const rect = canvas.getBoundingClientRect(), viewport = scroll.getBoundingClientRect()
    const x = rect.left + (18+(cursor.col+.5)*size)/(chart.cols*size+36)*rect.width
    const y = rect.top + (18+(chart.rows-1-cursor.row+.5)*size)/(chart.rows*size+36)*rect.height
    scroll.scrollLeft += x - viewport.left - scroll.clientWidth/2
    scroll.scrollTop += y - viewport.top - scroll.clientHeight/2
  }, [zoom,chart])
  useEffect(() => {
    let live = true
    loadCharts().then(data => {
      if (!live) return
      const list = data.charts.length ? data.charts : [sampleChart()]
      persisted.current = { charts: data.charts, active: data.active ?? '' }
      setCharts(list); setActive(list.some(c => c.id === data.active) ? data.active! : list[0].id); setReady(true)
    }).catch(() => { if (live) setError('保存領域を開けませんでした。ブラウザの設定を確認してください。') })
    return () => { live = false }
  }, [])
  useEffect(() => {
    if (!ready) return
    const next = { charts, active }
    // Serialize writes and compare with the last successfully committed state.
    saveQueue.current = saveQueue.current.then(async () => {
      await saveChanges(persisted.current, next)
      persisted.current = next
    }).catch(() => { setError('保存に失敗しました。バックアップを取得してください。') })
  }, [charts, active, ready])
  function move(n: number) { if (chart) setCharts(old => old.map(c => c.id === chart.id ? advance(c,n) : c)) }
  function back() { if (chart) setCharts(old => old.map(c => c.id === chart.id ? undo(c) : c)) }
  function edit(c: Chart, origin: 'progress' | 'list' | 'image' = 'progress') {
    editReturn.current = origin
    setDraft(structuredClone(c)); setBrush(0); setScreen('edit')
  }
  function newChart() { edit(createChart('新しいチャート', 20, 20),'list') }
  function saveDraft() {
    if (!draft || !isChart(draft)) { setError('チャートの内容を確認してください。'); return }
    const next = { ...draft, updatedAt: new Date().toISOString() }
    setCharts(old => old.some(c => c.id === next.id) ? old.map(c => c.id === next.id ? next : c) : [...old, next])
    setActive(next.id); setScreen('progress'); setDraft(null); setFromImage(false)
  }
  function cancelEdit() {
    setDraft(null)
    setScreen(editReturn.current)
  }
  function goBack() {
    if (screen === 'edit') { cancelEdit(); return }
    if (screen === 'image') { setFromImage(false); setScreen('list'); return }
    setScreen(screen === 'progress' ? 'list' : 'progress')
  }
  function exportData() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, charts, active }, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a'); a.href = url; a.download = 'crochet-charts.json'; a.click(); URL.revokeObjectURL(url)
  }
  async function importData(f: File) {
    try {
      const data: unknown = JSON.parse(await f.text())
      if (!data || typeof data !== 'object') throw Error()
      const obj = data as { version?: number; charts?: unknown[]; active?: string }
      if (obj.version !== 1 || !Array.isArray(obj.charts) || !obj.charts.length || !obj.charts.every(isChart)) throw Error()
      const imported = obj.charts as Chart[]
      if (new Set(imported.map(c => c.id)).size !== imported.length) throw Error()
      // Import as copies so existing local work is never overwritten.
      const copies = imported.map(c => ({ ...c, id: crypto.randomUUID() }))
      setCharts(old => [...old, ...copies]); setActive(copies[Math.max(0, imported.findIndex(c => c.id === obj.active))].id)
      setScreen('progress'); setError('')
    } catch { setError('JSON形式が無効です。エクスポートしたファイルを選択してください。') }
    if (file.current) file.current.value = ''
  }
  if (!ready || !chart) return <main className="shell"><p>{error || '読み込み中…'}</p></main>
  const loc = location(chart)
  const total = chart.rows*chart.cols
  const run = runLength(chart)
  const yarn = chart.palette[loc.color]
  const upcoming = Array.from({ length: Math.min(10, total-chart.position) }, (_, i) => location(chart,chart.position+i))
  return <main className="shell">
    <header className="top">
      <div><div className="eyebrow">CROCHET JOURNAL</div><h1>{screen === 'progress' ? chart.name + ' / ' + chart.cols + ' × ' + chart.rows : screen === 'list' ? 'CHARTS' : screen === 'edit' ? 'EDIT CHART' : screen === 'image' ? 'IMAGE CHART' : 'SETTINGS'}</h1></div>
      <button className="small" onClick={goBack}>{screen === 'progress' ? '一覧 ▾' : '戻る'}</button>
    </header>
    {error && <div role="alert" className="notice">{error} <button onClick={() => setError('')}>閉じる</button></div>}
    {screen === 'progress' && <>
      <section className="panel status">
        <div className="metrics">
          <div><div className="label">ROW</div><div className="number">{loc.done ? chart.rows : loc.row+1} <small>/ {chart.rows}</small></div></div>
          <div><div className="label">STITCH</div><div className="number">{loc.done ? chart.cols : loc.stitch+1} <small>/ {chart.cols}</small></div></div>
        </div>
        <div className="status-line">
          <div className="side">{loc.done ? 'FINISHED ✓' : <>{chart.mode === 'flat' ? (loc.row%2 === 0 ? 'KNIT（表）' : 'BACK（裏）') : 'ROUND'} {loc.dir === 'right' ? '→' : '←'}</>}</div>
          <div className="yarn"><Swatch yarn={yarn}/> {loc.done ? 'DONE' : yarn.name}</div>
        </div>
        <div className="progress-line"><Bear/><div className="meter" role="progressbar" aria-label="全体の進捗" aria-valuenow={chart.position} aria-valuemax={total}><div style={{ width: (chart.position/total*100)+'%' }}/></div><span className="count">{chart.position.toLocaleString()} / {total.toLocaleString()}</span></div>
      </section>
      <section className="panel chart-panel">
        <div className="section-head"><h2>CHART</h2><button className="small" onClick={() => { zoomToCursor.current = true; setZoom(z => z === 1 ? 2 : 1) }}>{zoom === 1 ? 'ZOOM +' : 'ZOOM −'}</button></div>
        <div ref={chartScroll} className="chart-scroll"><div className="canvas-wrap" style={{ width: (zoom*100)+'%' }}><ChartCanvas chart={chart}/></div></div>
        <div className="legend">{chart.palette.map((p,i) => <span key={i}><Swatch yarn={p}/>{p.name}</span>)}<span><i className="legend-done"/>DONE</span><span><i className="legend-next"/>NEXT</span></div>
      </section>
      <section className="panel preview">
        <h2>NEXT 10 STITCHES</h2>
        {loc.done ? <p>すべての段を編み終えました。</p> : <div className="tiles">{upcoming.map((p,i) => <div className="tile" key={i}><Swatch yarn={chart.palette[p.color]} className={i === 0 ? 'next' : ''}/><span>{i+1}</span></div>)}</div>}
      </section>
      <section className="actions">
        <button className="panel run" disabled={!run} onClick={() => move(run)}><span className="yarn"><Swatch yarn={yarn}/> {loc.done ? 'DONE' : yarn.name}</span><strong>+{run} {run === 1 ? 'STITCH' : 'STITCHES'}</strong></button>
        <div className="action-pair"><button disabled={loc.done} onClick={() => move(1)}>+1 STITCH</button><button disabled={!chart.history.length} onClick={back}>UNDO 1</button></div>
      </section>
      <footer><button className="small" onClick={() => edit(chart)}>チャート編集</button><button className="small" onClick={() => setScreen('settings')}>設定・データ管理</button></footer>
    </>}
    {screen === 'list' && <section className="panel chart-list">
      <div className="list-header"><div className="list-actions">
        <button onClick={newChart}>＋ 新規チャート</button>
        <button onClick={() => { setFromImage(true); setScreen('image') }}>▧ 画像からチャートを作成</button>
      </div><h2>保存済みチャート</h2></div>
      <div className="list-scroll">
      {charts.map(c => <button className="list-item" key={c.id} onClick={() => { setActive(c.id); setScreen('progress'); setZoom(1) }}>
        <ChartThumbnail chart={c}/><span className="list-info"><b>{c.name}</b><span>{c.cols} × {c.rows} · {Math.floor(c.position/(c.rows*c.cols)*100)}%</span></span>
      </button>)}
      </div>
    </section>}
    {fromImage && (screen === 'image' || screen === 'edit') && <div hidden={screen !== 'image'}>
      <ImageWizard onCancel={() => { setFromImage(false); setScreen('list') }} onEdit={c => edit(c,'image')}/>
    </div>}
    {screen === 'settings' && <section className="panel secondary"><h2>設定・データ管理</h2>
      <p>データはこのブラウザ内に保存されます。端末変更時は JSON を移してください。</p>
      <button onClick={exportData}>JSON エクスポート</button>
      <button onClick={() => file.current?.click()}>JSON インポート</button>
      <input ref={file} hidden type="file" accept=".json,application/json" onChange={e => { const f = e.target.files?.[0]; if (f) void importData(f) }}/>
      <p>インポートしたチャートはコピーとして追加されます。</p>
      <button onClick={() => edit(chart)}>編み方・チャートを編集</button>
    </section>}
    {screen === 'edit' && draft && <Editor draft={draft} setDraft={setDraft} brush={brush} setBrush={setBrush} save={saveDraft} cancel={cancelEdit}/>}
  </main>
}

function Editor({ draft: c, setDraft, brush, setBrush, save, cancel }: {
  draft: Chart; setDraft: (c: Chart) => void; brush: number; setBrush: (n: number) => void; save: () => void; cancel: () => void
}) {
  function resize(rows: number, cols: number) {
    if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1 || rows > 500 || cols > 500) return
    if (rows === c.rows && cols === c.cols) return
    setDraft({ ...c, rows, cols, cells: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, x) => c.cells[r]?.[x] ?? 0)), position: 0, history: [] })
  }
  function paint(row: number, col: number) {
    const cells = c.cells.slice(); cells[row] = cells[row].slice(); cells[row][col] = brush
    setDraft({ ...c, cells })
  }
  function yarnChange(i: number, value: Yarn) {
    setDraft({ ...c, palette: c.palette.map((p,j) => i === j ? value : p) })
  }
  const [row, setRow] = useState(1)
  const [col, setCol] = useState(1)
  return <section className="panel secondary editor">
    <label>チャート名<input value={c.name} maxLength={80} onChange={e => setDraft({ ...c, name: e.target.value })}/></label>
    <div className="fields">
      <label>段数<input type="number" min="1" max="500" key={'r'+c.rows} defaultValue={c.rows} onBlur={e => resize(Number(e.target.value),c.cols)}/></label>
      <label>目数<input type="number" min="1" max="500" key={'c'+c.cols} defaultValue={c.cols} onBlur={e => resize(c.rows,Number(e.target.value))}/></label>
    </div>
    <p className="hint">段数・目数を変更すると進捗と履歴がリセットされます。重なる範囲の色は保持されます。</p>
    <div className="fields">
      <label>編み方<select value={c.mode} onChange={e => setDraft({ ...c, mode: e.target.value as Chart['mode'], position: 0, history: [] })}><option value="flat">平編み</option><option value="round">輪編み</option></select></label>
      <label>開始方向<select value={c.start} onChange={e => setDraft({ ...c, start: e.target.value as Chart['start'], position: 0, history: [] })}><option value="right">左 → 右</option><option value="left">右 → 左</option></select></label>
    </div>
    <p className="hint">編み方・開始方向の変更でも進捗がリセットされます。</p>
    <h2>YARN PALETTE</h2>
    {c.palette.map((p,i) => <div className="palette-row" key={i}>
      <input type="radio" name="brush" checked={brush === i} onChange={() => setBrush(i)} aria-label={p.name+' を選択'}/>
      <input type="color" value={p.color} onChange={e => yarnChange(i,{ ...p, color: e.target.value })} aria-label="糸色"/>
      <input value={p.name} maxLength={24} onChange={e => yarnChange(i,{ ...p, name: e.target.value })} aria-label="色名"/>
    </div>)}
    <button disabled={c.palette.length >= 256} onClick={() => { setDraft({ ...c, palette: [...c.palette, { name: 'COLOR '+(c.palette.length+1), color: '#dd8196' }] }); setBrush(c.palette.length) }}>＋ 色を追加</button>
    <h2>CHART EDIT</h2><p>色を選び、マスをタップして塗ります。</p>
    <div className="edit-scroll"><ChartCanvas chart={c} editing onCell={paint}/></div>
    <div className="fields">
      <label>段<input type="number" min="1" max={c.rows} value={row} onChange={e => setRow(Number(e.target.value))}/></label>
      <label>列<input type="number" min="1" max={c.cols} value={col} onChange={e => setCol(Number(e.target.value))}/></label>
    </div>
    <button disabled={!Number.isInteger(row) || !Number.isInteger(col) || row < 1 || row > c.rows || col < 1 || col > c.cols} onClick={() => paint(row-1,col-1)}>指定マスに塗る</button>
    <div className="action-pair"><button onClick={save} disabled={!isChart(c)}>保存</button><button onClick={cancel}>キャンセル</button></div>
  </section>
}
createRoot(document.getElementById('root')!).render(<App/>)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(console.error) })
}
