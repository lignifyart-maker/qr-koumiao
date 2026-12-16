import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { Resvg } from '@resvg/resvg-js'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { listenAt, stopServing } from '../scripts/serve.mjs'

const demo='https://lignifyart-maker.github.io/qr-koumiao/'
const full='https://example.org/報名?年級=六年級&topic=貓咪🐈&sig=a%2Fb+2%3D&x=1&x=2#第一頁'
const encoded='https://example.com/one?a=abc+123&u=%23form%20top&n=9&n=10#s%202'
const images = async (page, format='png') => {
  const event = page.waitForEvent('download')
  if(format==='svg') await page.locator('#more').click()
  await page.locator(format==='png'?'#download':'#svg-download').click()
  const download=await event
  expect(download.suggestedFilename()).toBe('qr-koumiao.'+format)
  const file=await readFile(await download.path())
  if(format==='png') return PNG.sync.read(file)
  const vector=file.toString()
  expect(vector).not.toContain('https:')
  expect(vector).not.toMatch(/<image|<text|<script|foreignObject/)
  const raster=new Resvg(vector).render()
  return {data:raster.pixels,width:raster.width,height:raster.height}
}
function decode({data,width,height}){
  return jsQR(new Uint8ClampedArray(data.buffer,data.byteOffset,data.byteLength),width,height,{inversionAttempts:'dontInvert'})?.data
}
function checkMargin({data,width,height}){
  expect(height).toBe(width)
  expect(width).toBeGreaterThanOrEqual(1024)
  let minX=width,minY=height,maxX=0,maxY=0
  for(let i=0;i<data.length;i+=4){
    if (data[i+3]!==255 || (data[i]!==0 && data[i]!==255) || data[i]!==data[i+1] || data[i]!==data[i+2]) throw Error('non-binary pixels')
    if (!data[i]){
      const x=(i/4)%width, y=Math.floor(i/4/width)
      minX=Math.min(minX,x); maxX=Math.max(maxX,x); minY=Math.min(minY,y); maxY=Math.max(maxY,y)
    }
  }
  let run=0
  while(data[(minY*width+minX+run)*4]===0) run++
  const unit=run/7
  expect([minX,minY,width-1-maxX,height-1-maxY]).toEqual(Array(4).fill(unit*4))
}
const pagesWithErrors = new WeakMap()
test.beforeEach(async ({page})=>{
  const errors=[]
  pagesWithErrors.set(page,errors)
  page.on('pageerror',e=>errors.push(e.message))
})
test.afterEach(async ({page})=>expect(pagesWithErrors.get(page)).toEqual([]))

test('the same two-character name appears on the site, home screen and offline file',async({page})=>{
  const name='QR口苗'
  await page.goto('./')
  await expect(page.locator('.brand')).toHaveText(name)
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content',name)
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content',name)
  const href=await page.locator('link[rel="manifest"]').evaluate(link=>link.href)
  expect(href).toBe(new URL('./manifest.webmanifest',page.url()).href)
  const manifest=await (await page.request.get(href)).json()
  expect([manifest.name,manifest.short_name]).toEqual([name,name])
  await expect(page.locator('.github')).toHaveAttribute('href','https://github.com/lignifyart-maker/qr-koumiao')
  for(const lang of ['zh-Hant','en']){
    if(lang==='en') await page.locator('#language').click()
    await expect(page.locator('html')).toHaveAttribute('lang',lang)
    await expect(page).toHaveTitle(/^QR口苗 — /)
    await expect(page.locator('.brand')).toHaveText(name)
    await page.locator('#guide').click()
    await expect(page.locator('#bookmarklet')).toContainText(name)
    await page.locator('#close').click()
  }
  await page.locator('#demo').click()
  await expect(page.locator('#url')).toHaveValue(demo)
  expect(decode(await images(page))).toBe(demo)
  await page.goto(pathToFileURL('release/qr-koumiao.html').href)
  await expect(page.locator('.brand')).toHaveText(name)
  await expect(page).toHaveTitle(/^QR口苗 — /)
  await page.locator('#demo').click()
  expect(decode(await images(page))).toBe(demo)
})

test('paste once, export matching monochrome PNG and SVG with a four-module margin', async({page})=>{
  await page.goto('./')
  await page.locator('#url').fill(full)
  const png=await images(page)
  const svg=await images(page,'svg')
  for(const file of [png,svg]){
    expect(decode(file)).toBe(full)
    checkMargin(file)
  }
  expect(Buffer.compare(png.data,svg.data)).toBe(0)
})
test('no network access or stored history for addresses, no automatic redirects',async({page})=>{
  const contacts=[]
  page.on('request',req=>contacts.push(req.url()))
  await page.goto('./')
  await page.evaluate(()=>document.fonts.ready)
  await page.locator('#url').fill(encoded)
  await expect(page.locator('#caption')).toHaveText('example.com')
  expect(decode(await images(page))).toBe(encoded)
  const memory=await page.evaluate(async()=>({
    storage:JSON.stringify([localStorage,sessionStorage]),
    cache:(await Promise.all((await caches.keys()).map(async k=>(await(await caches.open(k)).keys()).map(r=>r.url)))).flat(),
    document:location.href
  }))
  const evidence=JSON.stringify([contacts,memory])
  expect(evidence).not.toMatch(/example\.com|abc\+123|%23form/)
  expect(contacts.every(u=>u.startsWith('http://127.0.0.1:'))).toBe(true)
  await page.reload()
  await expect(page.locator('#url')).toHaveValue('')
})
test('round trips paths, duplicate parameters, HTTP, IDNs and long links', async({page})=>{
  await page.goto('./')
  for(const [raw,want] of [['example.org/x?x=y#me','https://example.org/x?x=y#me'],['  '+encoded+'  ',encoded],
    ['http://127.0.0.1:8080/foo'],['https://例子.測試/中文?字=貓'],['https://example.org/?q='+'x'.repeat(450)]]){
    await page.locator('#url').fill(raw)
    await expect(page.locator('#code')).toBeVisible()
    expect(decode(await images(page))).toBe(want??raw)
  }
})
test('rejects non-web schemes, incomplete input and oversized bytes; stale QR cannot be saved',async({page})=>{
  await page.goto('./')
  await page.locator('#demo').click()
  for(const bad of ['hello world','https://','javascript:alert(1)','data:text/html,hello','ftp://example.org','https://u:p@example.org','http:////example.org','https://a..b','mailto:a@example.org','https://test.org/'+ '鳥'.repeat(800)]){
    await page.locator('#url').fill(bad)
    await page.locator('#url').press('Enter')
    await expect(page.locator('#notice')).toBeVisible()
    await expect(page.locator('#code')).toBeHidden()
    await expect(page.locator('#actions')).toBeHidden()
  }
  const prefix='https://test.org/'
  await page.locator('#url').fill(prefix+'x'.repeat(2331-prefix.length))
  await expect(page.locator('#code')).toBeVisible()
  await page.locator('#url').fill(prefix+'x'.repeat(2332-prefix.length))
  await expect(page.locator('#code')).toBeHidden()
  await page.locator('#clear').click()
  await expect(page.locator('#example')).toBeVisible()
  await expect(page.locator('#notice')).toBeHidden()
})
test('a launched shortcut decodes the fragment once and removes it from the address bar',async({page,baseURL})=>{
  const seen=[]
  page.on('request',r=>seen.push(r.url()))
  await page.goto('./#url='+encodeURIComponent(full))
  await expect(page.locator('#url')).toHaveValue(full)
  expect(page.url()).toBe(baseURL)
  expect(decode(await images(page))).toBe(full)
  expect(JSON.stringify(seen)).not.toContain('example.org')
  await page.goto('./')
  await page.reload()
  await page.locator('#guide').click()
  const bookmark=await page.locator('#bookmarklet').getAttribute('href')
  expect(bookmark).toContain(baseURL+'#url=')
  expect(bookmark).toContain('encodeURIComponent(location.href)')
  await page.locator('#close').click()
})
test('offline PWA reload after first visit: demo, font and export still work',async({page})=>{
  const dedicated=await listenAt(0)
  try {
    await page.goto('http://127.0.0.1:'+dedicated.address().port+'/qr-koumiao/')
    await page.waitForFunction(()=>!!navigator.serviceWorker?.controller)
    await page.evaluate(()=>document.fonts.ready)
  } finally { await stopServing(dedicated) }
  await page.reload()
  await page.locator('#demo').click()
  await page.evaluate(()=>document.fonts.ready)
  await expect(page.locator('#code')).toBeVisible()
  expect(await page.evaluate(()=>document.fonts.check('800 26px RoundTC','貼上網址'))).toBeTruthy()
  const payload=await page.locator('#url').inputValue()
  expect(payload).toMatch(/^https:\/\/.+\.github\.io\//)
  expect(decode(await images(page))).toBe(payload)
  await page.locator('#about').click()
  await expect(page.locator('#offline-status')).toContainText('已可離線')
})
test('single-file release runs from disk without any server or external assets',async({page,context})=>{
  const calls=[]
  page.on('request',r=>calls.push(r.url()))
  await context.route(/^https?:/,route=>route.abort('internetdisconnected'))
  await page.goto(pathToFileURL('release/qr-koumiao.html').href)
  await page.locator('#url').fill(demo)
  await page.evaluate(()=>document.fonts.ready)
  expect(decode(await images(page))).toBe(demo)
  expect(calls.filter(s=>/^https?:/.test(s))).toEqual([])
})
test('a scannable zoomed image is available even without the native share API',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'share',{value:undefined}))
  await page.goto('./')
  await page.locator('#url').fill(encoded)
  await page.locator('#share').click()
  await expect(page.locator('#scan-view')).toBeVisible()
  await expect(page.locator('#scan-url')).toHaveValue(encoded)
  const shot=await page.locator('#scan-image').screenshot()
  expect(decode(PNG.sync.read(shot))).toBe(encoded)
  await page.locator('#scan-close').click()
  await expect(page.locator('#scan-url')).toHaveValue('')
  await page.locator('.print').press('Enter')
  await expect(page.locator('#scan-view')).toBeVisible()
})
