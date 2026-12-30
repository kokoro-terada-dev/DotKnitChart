import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
async function files(dir, prefix = '') {
  const entries = await readdir(dir, { withFileTypes: true })
  const result = []
  for (const entry of entries) {
    const relative = prefix + entry.name
    if (entry.isDirectory()) result.push(...await files(join(dir, entry.name), relative + '/'))
    else if (relative !== 'sw.js') result.push(relative)
  }
  return result.sort()
}
const assets = await files('dist')
const hash = createHash('sha256')
for (const asset of assets) hash.update(await readFile(join('dist', asset)))
const version = hash.digest('hex').slice(0, 12)
await writeFile('dist/sw.js', `
const prefix = 'crochet-chart:' + self.registration.scope + ':';
const cacheName = prefix + '${version}';
const assets = ${JSON.stringify(assets.map(a => './' + a))};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith(caches.open(cacheName).then(async cache => {
    const hit = await cache.match(event.request, { ignoreSearch: true });
    if (hit) return hit;
    if (event.request.mode === 'navigate') return (await cache.match('./index.html')) || fetch(event.request);
    return fetch(event.request);
  }));
});
`)
