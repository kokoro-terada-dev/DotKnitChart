import { type Chart, isChart } from './model.ts'

type Definition = Omit<Chart, 'position' | 'history'>
type Progress = Pick<Chart, 'id' | 'position' | 'history' | 'updatedAt'>
type Snapshot = { charts: Chart[]; active: string }
export type Appearance = { background: string; fill: string; button: string }
export const defaultAppearance: Appearance = { background: '#dce8d5', fill: '#fff4db', button: '#c2d3e8' }
function validColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
}
function appearanceFrom(value: unknown): Appearance {
  const a = value && typeof value === 'object' ? value as Partial<Appearance> & { frame?: string } : {}
  return {
    background: validColor(a.background) ? a.background : defaultAppearance.background,
    fill: validColor(a.fill) ? a.fill :
      validColor(a.frame) && a.frame.toLowerCase() !== '#354477' ? a.frame : defaultAppearance.fill,
    button: validColor(a.button) ? a.button : defaultAppearance.button
  }
}
let database: Promise<IDBDatabase> | undefined

function split(chart: Chart): { definition: Definition; progress: Progress } {
  const { position, history, ...definition } = chart
  return { definition, progress: { id: chart.id, position, history, updatedAt: chart.updatedAt } }
}
function db() {
  return database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('crochet-chart', 2)
    request.onupgradeneeded = event => {
      const d = request.result
      if (event.oldVersion < 1) {
        d.createObjectStore('charts', { keyPath: 'id' })
        d.createObjectStore('settings')
      }
      const progress = d.createObjectStore('progress', { keyPath: 'id' })
      if (event.oldVersion === 1) {
        // Migrate in the upgrade transaction so both stores remain consistent.
        const cursor = request.transaction!.objectStore('charts').openCursor()
        cursor.onsuccess = () => {
          const entry = cursor.result
          if (!entry) return
          const { definition, progress: state } = split(entry.value as Chart)
          progress.put(state)
          entry.update(definition)
          entry.continue()
        }
      }
    }
    request.onsuccess = () => {
      request.result.onversionchange = () => { request.result.close(); database = undefined }
      resolve(request.result)
    }
    request.onerror = () => { database = undefined; reject(request.error) }
    request.onblocked = () => { reject(Error('他のタブを閉じて再読み込みしてください。')) }
  })
}
export async function loadCharts(): Promise<{ charts: Chart[]; active: string | undefined; appearance: Appearance }> {
  const d = await db()
  return new Promise((resolve, reject) => {
    const tx = d.transaction(['charts', 'progress', 'settings'], 'readonly')
    const definitions = tx.objectStore('charts').getAll()
    const progress = tx.objectStore('progress').getAll()
    const active = tx.objectStore('settings').get('active')
    const appearance = tx.objectStore('settings').get('appearance')
    tx.oncomplete = () => {
      const states = new Map((progress.result as Progress[]).map(p => [p.id, p]))
      const charts = (definitions.result as Definition[]).map(def => {
        const p = states.get(def.id)
        return { ...def, position: p?.position ?? 0, history: p?.history ?? [],
          updatedAt: p && p.updatedAt > def.updatedAt ? p.updatedAt : def.updatedAt }
      }).filter(isChart)
      resolve({ charts, active: active.result as string | undefined, appearance: appearanceFrom(appearance.result) })
    }
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}
export async function saveAppearance(appearance: Appearance) {
  const d = await db()
  return new Promise<void>((resolve,reject) => {
    const tx = d.transaction('settings','readwrite')
    tx.objectStore('settings').put(appearanceFrom(appearance),'appearance')
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}
// Chart objects are immutable in React. Comparing their large fields by
// reference avoids walking the grid for every progress operation.
export function changes(previous: Snapshot, next: Snapshot) {
  const before = new Map(previous.charts.map(c => [c.id, c]))
  const definitions: Definition[] = []
  const progress: Progress[] = []
  for (const c of next.charts) {
    const old = before.get(c.id)
    const defChanged = !old || c.name !== old.name || c.mode !== old.mode || c.start !== old.start ||
      c.rows !== old.rows || c.cols !== old.cols || c.cells !== old.cells ||
      c.palette !== old.palette || c.createdAt !== old.createdAt
    const progressChanged = !old || c.position !== old.position || c.history !== old.history
    if (defChanged || progressChanged) {
      const parts = split(c)
      if (defChanged) definitions.push(parts.definition)
      if (progressChanged) progress.push(parts.progress)
    }
    before.delete(c.id)
  }
  return { definitions, progress, removed: [...before.keys()], activeChanged: previous.active !== next.active }
}
export async function saveChanges(previous: Snapshot, next: Snapshot) {
  const diff = changes(previous, next)
  if (!diff.definitions.length && !diff.progress.length && !diff.removed.length && !diff.activeChanged) return
  const d = await db()
  const stores: string[] = []
  if (diff.definitions.length || diff.removed.length) stores.push('charts')
  if (diff.progress.length || diff.removed.length) stores.push('progress')
  if (diff.activeChanged) stores.push('settings')
  return new Promise<void>((resolve, reject) => {
    const tx = d.transaction(stores, 'readwrite')
    for (const def of diff.definitions) tx.objectStore('charts').put(def)
    for (const p of diff.progress) tx.objectStore('progress').put(p)
    for (const id of diff.removed) {
      tx.objectStore('charts').delete(id)
      tx.objectStore('progress').delete(id)
    }
    if (diff.activeChanged) tx.objectStore('settings').put(next.active, 'active')
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}
