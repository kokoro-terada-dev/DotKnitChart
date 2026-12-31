import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { type Chart, type Yarn, advance, createChart, isChart, location, runLength, undo } from './model'
import { defaultAppearance, loadCharts, saveAppearance, saveChanges, type Appearance } from './storage'
import { ChartCanvas } from './ChartCanvas'
import { ChartThumbnail } from './ChartThumbnail'
import { frameFromFill, readableInk } from './colors'
import { ImageWizard } from './ImageWizard'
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
type MenuKind = 'blank' | 'image' | 'create' | 'list' | 'settings'
function MenuIcon({ kind }: { kind: MenuKind }) {
  return <svg className="menu-icon" viewBox="0 0 48 48" aria-hidden="true">
    <g stroke="var(--edge)" strokeWidth="2.5" strokeLinejoin="miter" fill="#faf4e7">
      {(kind === 'blank' || kind === 'create') && <>
        <path d="M10 5h21l8 8v30H10z"/><path d="M30 5v10h9" fill="#a9cae8"/>
        <path d="M15 21h18M15 27h18M15 33h18M21 18v19M27 18v19" fill="none" strokeWidth="1.5"/>
        {kind === 'create' && <path d="M5 31h5v-5h6v5h5v6h-5v5h-6v-5H5z" fill="#9dc4e7"/>}
      </>}
      {kind === 'image' && <><path d="M5 8h38v32H5z"/><circle cx="32" cy="17" r="4" fill="#f0cf9f"/><path d="M7 36l11-15 8 10 5-6 10 11z" fill="#9dc4e7"/></>}
      {kind === 'list' && <><path d="M9 6h28v32H9z" fill="#a9cae8"/><path d="M5 13h32v30H5z"/><path d="M11 20h19M11 27h19M11 34h14" fill="none"/></>}
      {kind === 'settings' && <><path d="M6 12h36M6 24h36M6 36h36" fill="none"/><path d="M13 7h7v10h-7zM28 19h7v10h-7zM16 31h7v10h-7z" fill="#9dc4e7"/></>}
    </g>
  </svg>
}
function MenuCard({ kind, title, description, onClick }: {
  kind: MenuKind; title: string; description?: string; onClick: () => void
}) {
  return <button className="menu-card" onClick={onClick}>
    <span className="menu-icon-box"><MenuIcon kind={kind}/></span>
    <span className="menu-copy"><strong>{title}</strong>{description && <span>{description}</span>}</span>
    <span className="menu-arrow" aria-hidden="true">›</span>
  </button>
}
function HomePage({ navigate }: { navigate: (screen: 'create' | 'list' | 'settings') => void }) {
  return <>
    <section className="panel home-hero">
      <div className="hero-copy">
        <h2>かぎ針編み<br/>ドットチャート</h2>
        <p>模様を作って、編み進める。<br/>チャートと進捗をひとつの場所に。</p>
      </div>
      <svg className="hero-art" viewBox="0 0 120 120" aria-hidden="true">
        <defs><pattern id="hero-grid" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M9 0H0V9" fill="none" stroke="#a8a5c7" strokeWidth="1"/></pattern></defs>
        <path d="M5 5h108v108H5z" fill="#e5e3fa" stroke="var(--edge)" strokeWidth="3"/>
        <path d="M10 10h98v98H10z" fill="url(#hero-grid)"/>
        <path d="M22 31h9v-9h18v9h9v9h9v-9h9v-9h18v9h9v27h-9v9h-9v9h-9v9h-9v9h-9v-9h-9v-9h-9v-9h-9v-9h-9z" fill="#72add3" stroke="var(--edge)" strokeWidth="2"/>
        <path d="M36 35h9v9h-9zM72 47h9v9h-9z" fill="#faf4e7"/>
      </svg>
    </section>
    <nav className="menu-grid home-menu" aria-label="メインメニュー">
      <MenuCard kind="create" title="新規作成" onClick={() => navigate('create')}/>
      <MenuCard kind="list" title="保存済みチャート一覧" onClick={() => navigate('list')}/>
      <MenuCard kind="settings" title="設定" onClick={() => navigate('settings')}/>
    </nav>
    <p className="home-note">データはこのブラウザ内に保存されます。</p>
  </>
}
type Screen = 'home' | 'create' | 'progress' | 'list' | 'edit' | 'settings' | 'image'
function App() {
  const [charts, setCharts] = useState<Chart[]>([])
  const [active, setActive] = useState('')
  const [ready, setReady] = useState(false)
  const [screen, setScreen] = useState<Screen>('home')
  const [zoom, setZoom] = useState(1)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<Chart | null>(null)
  const [brush, setBrush] = useState(0)
  const [fromImage, setFromImage] = useState(false)
  const [appearance, setAppearance] = useState<Appearance>(defaultAppearance)
  const file = useRef<HTMLInputElement>(null)
  const chartScroll = useRef<HTMLDivElement>(null)
  const zoomToCursor = useRef(false)
  const editReturn = useRef<'progress' | 'list' | 'image' | 'create'>('progress')
  const imageReturn = useRef<'list' | 'create'>('create')
  const persisted = useRef<{ charts: Chart[]; active: string }>({ charts: [], active: '' })
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  const chart = charts.find(c => c.id === active)
  useLayoutEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--page-bg',appearance.background)
    root.style.setProperty('--paper',appearance.fill)
    root.style.setProperty('--edge',frameFromFill(appearance.fill))
    root.style.setProperty('--blue',appearance.button)
    root.style.setProperty('--button-ink',readableInk(appearance.button))
    root.style.setProperty('--panel-ink',readableInk(appearance.fill))
    root.style.setProperty('--page-ink',readableInk(appearance.background))
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',appearance.background)
  }, [appearance])
  function changeAppearance(next: Appearance) {
    setAppearance(next)
    saveAppearance(next).catch(() => setError('色設定の保存に失敗しました。'))
  }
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
      const list = data.charts
      setAppearance(data.appearance)
      persisted.current = { charts: data.charts, active: data.active ?? '' }
      setCharts(list); setActive(list.some(c => c.id === data.active) ? data.active! : list[0]?.id ?? ''); setReady(true)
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
  function edit(c: Chart, origin: 'progress' | 'list' | 'image' | 'create' = 'progress') {
    editReturn.current = origin
    setDraft(structuredClone(c)); setBrush(0); setScreen('edit')
  }
  function newChart(origin: 'list' | 'create') { edit(createChart('新しいチャート', 20, 20),origin) }
  function startImage(origin: 'list' | 'create') {
    imageReturn.current = origin; setFromImage(true); setScreen('image')
  }
  function cancelImage() { setFromImage(false); setScreen(imageReturn.current) }
  function saveDraft() {
    if (!draft || !isChart(draft)) { setError('チャートの内容を確認してください。'); return }
    const next = { ...draft, updatedAt: new Date().toISOString() }
    const existing = charts.some(c => c.id === next.id)
    setCharts(old => old.some(c => c.id === next.id) ? old.map(c => c.id === next.id ? next : c) : [...old, next])
    if (existing && editReturn.current === 'list') setScreen('list')
    else { setActive(next.id); setScreen('progress') }
    setDraft(null); setFromImage(false)
  }
  function cancelEdit() {
    setDraft(null)
    setScreen(editReturn.current)
  }
  function goBack() {
    if (screen === 'edit') { cancelEdit(); return }
    if (screen === 'image') { cancelImage(); return }
    setScreen(screen === 'progress' ? 'list' : 'home')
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
  if (!ready) return <main className="shell"><p>{error || '読み込み中…'}</p></main>
  const loc = chart ? location(chart) : null
  const total = chart ? chart.rows*chart.cols : 0
  const run = chart ? runLength(chart) : 0
  const yarn = chart && loc ? chart.palette[loc.color] : null
  const upcoming = chart ? Array.from({ length: Math.min(10, total-chart.position) }, (_, i) => location(chart,chart.position+i)) : []
  return <main className="shell">
    <header className="top">
      <div><h1>{screen === 'home' ? 'ドット編みチャート' : screen === 'progress' && chart ? chart.name + ' / ' + chart.cols + ' × ' + chart.rows : screen === 'list' ? '保存済みチャート' : screen === 'create' ? '新規作成' : screen === 'edit' ? 'EDIT CHART' : screen === 'image' ? 'IMAGE CHART' : '設定'}</h1></div>
      {screen !== 'home' && <button className="small" onClick={goBack}>戻る</button>}
    </header>
    {error && <div role="alert" className="notice">{error} <button onClick={() => setError('')}>閉じる</button></div>}
    {screen === 'home' && <HomePage navigate={setScreen}/>}
    {screen === 'create' && <section className="panel secondary">
      <h2>チャートの作成方法</h2>
      <div className="menu-grid">
        <MenuCard kind="blank" title="0からチャート作成" description="目数・段数を決めて、好きな色でマスを塗ります。" onClick={() => newChart('create')}/>
        <MenuCard kind="image" title="画像からチャート作成" description="写真やイラストを選び、色数や大きさを調整します。" onClick={() => startImage('create')}/>
      </div>
    </section>}
    {screen === 'progress' && chart && loc && yarn && <>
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
        <div className="chart-bottom">
          <div className="legend">{chart.palette.map((p,i) => <span key={i}><Swatch yarn={p}/>{p.name}</span>)}<span><i className="legend-done"/>DONE</span><span><i className="legend-next"/>NEXT</span></div>
          <button className="small chart-edit" onClick={() => edit(chart)}>チャート編集</button>
        </div>
      </section>
      <section className="panel preview">
        <h2>NEXT 10 STITCHES</h2>
        {loc.done ? <p>すべての段を編み終えました。</p> : <div className="tiles">{upcoming.map((p,i) => <div className="tile" key={i}><Swatch yarn={chart.palette[p.color]} className={i === 0 ? 'next' : ''}/><span>{i+1}</span></div>)}</div>}
      </section>
      <section className="actions">
        <button className="panel run" disabled={!run} onClick={() => move(run)}><span className="yarn"><Swatch yarn={yarn}/> {loc.done ? 'DONE' : yarn.name}</span><strong>+{run} {run === 1 ? 'STITCH' : 'STITCHES'}</strong></button>
        <div className="action-pair"><button disabled={loc.done} onClick={() => move(1)}>+1 STITCH</button><button disabled={!chart.history.length} onClick={back}>UNDO 1</button></div>
      </section>
    </>}
    {screen === 'list' && <section className="panel chart-list">
      <div className="list-header"><div className="list-actions">
        <button onClick={() => newChart('list')}>＋ 新規チャート</button>
        <button onClick={() => startImage('list')}>▧ 画像からチャートを作成</button>
      </div></div>
      <div className="list-scroll">
      {!charts.length && <p className="empty-list">保存済みのチャートはまだありません。</p>}
      {charts.map(c => <div className="list-entry" key={c.id}>
        <button className="list-item" onClick={() => { setActive(c.id); setScreen('progress'); setZoom(1) }}>
          <ChartThumbnail chart={c}/><span className="list-info"><b>{c.name}</b><span>{c.cols} × {c.rows} · {Math.floor(c.position/(c.rows*c.cols)*100)}%</span></span>
        </button>
        <button className="list-edit" aria-label={c.name+' を編集'} onClick={() => edit(c,'list')}>編集</button>
      </div>)}
      </div>
    </section>}
    {fromImage && (screen === 'image' || screen === 'edit') && <div hidden={screen !== 'image'}>
      <ImageWizard onCancel={cancelImage} onEdit={c => edit(c,'image')}/>
    </div>}
    {screen === 'settings' && <section className="panel secondary"><h2>設定・データ管理</h2>
      <fieldset className="theme-picker">
        <legend>キュートの配色</legend>
        <label className="color-setting">背景<input type="color" value={appearance.background} onChange={e => changeAppearance({ ...appearance, background: e.target.value })}/></label>
        <label className="color-setting">枠内の塗りつぶし<input type="color" value={appearance.fill} onChange={e => changeAppearance({ ...appearance, fill: e.target.value })}/></label>
        <label className="color-setting">ボタン<input type="color" value={appearance.button} onChange={e => changeAppearance({ ...appearance, button: e.target.value })}/></label>
        <button onClick={() => changeAppearance({ ...defaultAppearance })}>初期の配色に戻す</button>
      </fieldset>
      <p>データはこのブラウザ内に保存されます。端末変更時は JSON を移してください。</p>
      <button onClick={exportData}>JSON エクスポート</button>
      <button onClick={() => file.current?.click()}>JSON インポート</button>
      <input ref={file} hidden type="file" accept=".json,application/json" onChange={e => { const f = e.target.files?.[0]; if (f) void importData(f) }}/>
      <p>インポートしたチャートはコピーとして追加されます。</p>
    </section>}
    {screen === 'edit' && draft && <Editor draft={draft} setDraft={setDraft} brush={brush} setBrush={setBrush} save={saveDraft} cancel={cancelEdit} locked={editReturn.current === 'progress'}/>}
  </main>
}

function Editor({ draft: c, setDraft, brush, setBrush, save, cancel, locked }: {
  draft: Chart; setDraft: (c: Chart) => void; brush: number; setBrush: (n: number) => void; save: () => void; cancel: () => void; locked: boolean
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
      <label>段数<input disabled={locked} type="number" min="1" max="500" key={'r'+c.rows} defaultValue={c.rows} onBlur={e => resize(Number(e.target.value),c.cols)}/></label>
      <label>目数<input disabled={locked} type="number" min="1" max="500" key={'c'+c.cols} defaultValue={c.cols} onBlur={e => resize(c.rows,Number(e.target.value))}/></label>
    </div>
    <p className="hint">{locked ? '進捗画面からの編集では段数・目数を変更できません。' : '段数・目数を変更すると進捗と履歴がリセットされます。重なる範囲の色は保持されます。'}</p>
    <div className="fields">
      <label>編み方<select disabled={locked} value={c.mode} onChange={e => setDraft({ ...c, mode: e.target.value as Chart['mode'], position: 0, history: [] })}><option value="flat">平編み</option><option value="round">輪編み</option></select></label>
      <label>開始方向<select disabled={locked} value={c.start} onChange={e => setDraft({ ...c, start: e.target.value as Chart['start'], position: 0, history: [] })}><option value="right">左 → 右</option><option value="left">右 → 左</option></select></label>
    </div>
    {!locked && <p className="hint">編み方・開始方向の変更でも進捗がリセットされます。</p>}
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
