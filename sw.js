/* Only cache this app's public, fixed asset list, never arbitrary paths or pasted URLs. */
const scope = self.registration.scope
const prefix = 'qr-koumiao:' + scope + ':'
const version = prefix + '8e3e1a1451d5f9af'
const assets = ["pdf-reader.js","app.js","app.css","fredoka-500.woff2","fredoka-600.woff2","fredoka-675.woff2","round-tc.woff2","round-tc-black.woff2","icon.svg","apple-touch-icon.png","icon-192.png","icon-512.png","manifest.webmanifest","index.html"].map(file => new URL(file, scope).href)
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(version)
    await cache.addAll(assets.map(url => new Request(url,{cache:'reload'})))
    await self.skipWaiting()
  })())
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== version).map(k => caches.delete(k)))
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const path = new URL(event.request.url)
  path.hash = ''
  path.search = ''
  const target = [scope,scope+'v.html',scope+'f.html'].includes(path.href) ? scope+'index.html' : path.href
  if (!assets.includes(target)) return
  event.respondWith((async () => {
    const cache = await caches.open(version)
    return (await cache.match(target)) || fetch(event.request)
  })())
})