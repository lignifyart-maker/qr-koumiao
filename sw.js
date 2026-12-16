/* Only cache this app's public, fixed asset list, never arbitrary paths or pasted URLs. */
const scope = self.registration.scope
const prefix = 'qr-koumiao:' + scope + ':'
const version = prefix + '6ac8bdd9cb14fdc5'
const assets = new Map(Object.entries({"pdf-reader.js":"NGuwBvWZJW28VT+BZqoAruinR1+mPJk3JnJEUER3eFQ=","app.js":"65nSpj25my3H8KahGgJNPmsZBm8+n4UrySoPMs9eJMg=","app.css":"tPNMR0/SYMNsqcmqEYt0Ac4NDWhSEmQDgX7iaFacyNQ=","fredoka-500.woff2":"7P+Zh2+mp+4erCje/hRmtuuFZpNwm9jl7Mi2UWZHYNI=","fredoka-600.woff2":"K/ZvKIB62wg4/ati+tLjTopM7dXNt876rO4fQ+Xa0nY=","fredoka-675.woff2":"ntubT7gv3UROlxqs60+5+uHonfqh3lBiO/yrdcP+iAY=","round-tc.woff2":"VbuPT7ZZRgCAMeww/ailR/f4l5GT1PPD+LOdTvhQ8HU=","round-tc-black.woff2":"xgF3JeudfxumZ+RrdqpZh7ON1pmbZQdAa/e0Oxpo8UI=","icon.svg":"IF3RAw3Oww0R6hgEF6sWDXyELhkQmjwb6uUppMbz0lg=","apple-touch-icon.png":"R0BdVqgmsAgSmF1wbEVx192RCpeaLGCgGAIB9UBG2fU=","icon-192.png":"u37MubTGcwG9KPhhvV24ADmeOGxvVwHUoAV99utOuuw=","icon-512.png":"44YBoueI06AKp3EcTfo7yTQGbn3tUqgD3M/h69i1A0Y=","manifest.webmanifest":"1OYRSI51f+PMjpevvAoIhD416NDWOeqN41SyRiENY1A=","index.html":"hovLbuo9oR6fQK+gq/hx5BmcWOuzN2hcBquKxDGktRk="}).map(([file,hash]) => [scope+file,hash]))
const reader = scope+'pdf-reader.js'

// Reuse the browser's first page load and unchanged files from older versions.
// Filenames are stable across releases, so check the bytes before reusing them.
async function matches(url, response) {
  if (response?.status !== 200 || response.redirected) return false
  const digest = await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer())
  return btoa(String.fromCharCode(...new Uint8Array(digest))) === assets.get(url)
}
async function loadAsset(url) {
  for (const cache of ['force-cache','reload']) {
    const response = await fetch(url,{cache,redirect:'error'})
    if (await matches(url,response)) return response
  }
  throw Error('Asset does not match this build')
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const previous = (await caches.keys()).filter(k => k.startsWith(prefix) && k !== version)
    const cache = await caches.open(version)
    await Promise.all([...assets.keys()].map(async url => {
      for (const cacheName of previous) {
        const saved = await caches.match(url,{cacheName})
        if (await matches(url,saved)) {
          await cache.put(url,saved)
          return
        }
      }
      // An upgrade can retain an identical reader, but never download it here.
      if (url !== reader) await cache.put(url,await loadAsset(url))
    }))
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

// A PDF preview is the only feature that needs the reader. Only the static
// worker script enters the cache, never a document or a URL from a QR code.
let pendingReader
async function pdfReader() {
  const cache = await caches.open(version)
  const saved = await cache.match(reader)
  if (saved) return saved
  if (!pendingReader) {
    pendingReader = loadAsset(reader).then(async response => {
      // Storage limits should not prevent an online preview.
      await cache.put(reader,response.clone()).catch(() => {})
      return response
    }).finally(() => { pendingReader = undefined })
  }
  return (await pendingReader).clone()
}

self.addEventListener('message', event => {
  // A fast first drop may have started the worker before clients.claim().
  if (event.data === 'cache-pdf-reader') event.waitUntil(pdfReader().catch(() => {}))
})
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  if (event.request.url === reader) {
    event.respondWith(pdfReader().catch(() => new Response(null,{status:503})))
    return
  }
  const path = new URL(event.request.url)
  path.hash = ''
  path.search = ''
  const target = [scope,scope+'v.html',scope+'f.html'].includes(path.href) ? scope+'index.html' : path.href
  if (target === reader || !assets.has(target)) return
  event.respondWith((async () => {
    const cache = await caches.open(version)
    return (await cache.match(target)) || fetch(event.request)
  })())
})