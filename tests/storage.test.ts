import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, createChart, undo } from '../src/model.ts'
import { changes, defaultAppearance, loadCharts, saveChanges, saveAppearance } from '../src/storage.ts'

function open(version?: number): Promise<IDBDatabase> {
  return new Promise((resolve,reject) => {
    const r = version ? indexedDB.open('crochet-chart',version) : indexedDB.open('crochet-chart')
    r.onupgradeneeded = () => {
      r.result.createObjectStore('charts',{ keyPath: 'id' })
      r.result.createObjectStore('settings')
    }
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
function read(db: IDBDatabase, store: string, key: string): Promise<unknown> {
  return new Promise((resolve,reject) => {
    const tx = db.transaction(store,'readonly')
    const r = tx.objectStore(store).get(key)
    tx.oncomplete = () => resolve(r.result)
    tx.onerror = () => reject(tx.error)
  })
}
test('v1 migration preserves progress and subsequent writes only change progress', async () => {
  const original = advance(createChart('legacy',3,4),2)
  const old = await open(1)
  await new Promise<void>((resolve,reject) => {
    const tx = old.transaction(['charts','settings'],'readwrite')
    tx.objectStore('charts').put(original)
    tx.objectStore('settings').put(original.id,'active')
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  old.close()
  const loaded = await loadCharts()
  assert.deepEqual(loaded.appearance,defaultAppearance)
  const appearance = { background: '#ffeedd', fill: '#664488', button: '#aabbcc' }
  await saveAppearance(appearance)
  assert.deepEqual((await loadCharts()).appearance,appearance)
  assert.deepEqual(loaded.charts,[original])
  assert.equal(loaded.active,original.id)
  const db = await open()
  const definition = await read(db,'charts',original.id) as Record<string,unknown>
  assert.equal('position' in definition,false)
  assert.equal('history' in definition,false)
  const before = { charts: loaded.charts, active: original.id }
  const after = { charts: [advance(loaded.charts[0],1)], active: original.id }
  const diff = changes(before,after)
  assert.equal(diff.definitions.length,0)
  assert.equal(diff.progress.length,1)
  assert.equal(diff.activeChanged,false)
  await saveChanges(before,after)
  assert.deepEqual((await loadCharts()).appearance,appearance)
  assert.deepEqual(await read(db,'charts',original.id),definition)
  const restored = await loadCharts()
  assert.equal(restored.charts[0].position,3)
  const undone = { charts: [undo(after.charts[0])], active: original.id }
  await saveChanges(after,undone)
  assert.equal((await loadCharts()).charts[0].position,2)
  const edited = { charts: [{ ...undone.charts[0], name: 'renamed' }], active: original.id }
  assert.equal(changes(undone,edited).definitions.length,1)
  assert.equal(changes(undone,edited).progress.length,0)
  await saveChanges(undone,edited)
  assert.equal((await loadCharts()).charts[0].name,'renamed')
  db.close()
})
