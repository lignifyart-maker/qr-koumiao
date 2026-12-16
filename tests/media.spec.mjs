import { test, expect } from '@playwright/test'
import { GifReader, GifWriter } from 'omggif'
import { PNG } from 'pngjs'
import jsQR from 'jsqr'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { sampleGif } from '../scripts/pocket-demo.mjs'
import { restoreGif } from '../src/compact.ts'
import { checkGifDownload } from './check-gif.mjs'

const heart = Buffer.from(sampleGif())
const asset = {name:'heart.gif',mimeType:'image/gif',buffer:heart}
const offline = pathToFileURL('release/qr-koumiao.html').href
const errors = new WeakMap()
test.beforeEach(async({page})=>{
  const caught=[]
  errors.set(page,caught)
  page.on('pageerror',e=>caught.push(e.message))
})
test.afterEach(async({page})=>expect(errors.get(page)).toEqual([]))

async function send(page,kind='drop',files=[asset]) {
  return page.evaluate(({kind,files})=>{
    const transfer = new DataTransfer()
    for (const f of files) {
      transfer.items.add(new File([Uint8Array.from(atob(f.b64),s=>s.charCodeAt(0))],f.name,{type:f.mimeType}))
    }
    function dispatch(type){
      const event=new Event(type,{bubbles:true,cancelable:true})
      Object.defineProperty(event,type==='paste'?'clipboardData':'dataTransfer',{value:transfer})
      return !document.querySelector('main').dispatchEvent(event)
    }
    if(kind==='drop') { dispatch('dragenter'); dispatch('dragover') }
    const showed = !document.querySelector('#drop-veil').hidden
    return [showed,dispatch(kind),document.querySelector('#drop-veil').hidden]
  },{kind,files:files.map(({name,mimeType,buffer})=>({name,mimeType,b64:buffer.toString('base64')}))})
}
async function download(page,id) {
  if (id==='#save-media') await expect(page.locator(id)).toHaveAttribute('href',/^(blob:|data:image)/)
  const waiting=page.waitForEvent('download')
  await page.locator(id).click()
  return readFile(await (await waiting).path())
}
async function extract(page) {
  await expect(page.locator('#packed')).toBeVisible()
  const data=await download(page,'#download')
  const img=PNG.sync.read(data)
  const code=jsQR(new Uint8ClampedArray(img.data),img.width,img.height,{inversionAttempts:'dontInvert'})
  expect(code).toBeTruthy()
  expect(code.data.length).toBeLessThanOrEqual(2000)
  expect(code.data).toMatch(/^https?:\/\/[^?#]+(?:#p=[\w-]+|v\.html#g=[1-9]\d{1,599})$/)
  const digits=code.data.split('#g=')[1]
  const side=17+4*code.version
  if(digits) expect(side).toBeLessThanOrEqual(57)
  const bytes=digits ? Buffer.from(restoreGif(digits)) : Buffer.from(code.data.split('#p=')[1],'base64url')
  const src=await page.locator('#mini').getAttribute('src')
  return {url:code.data,bytes,data,src,side}
}
function inspect(bytes) {
  const reader=new GifReader(bytes)
  const pixels=Buffer.alloc(reader.width*reader.height*4)
  const frames=[]
  let duration=0
  for(let i=0;i<reader.numFrames();i++) {
    reader.decodeAndBlitFrameRGBA(i,pixels)
    frames.push(Buffer.from(pixels))
    duration+=reader.frameInfo(i).delay
  }
  return {frames,duration,width:reader.width,height:reader.height}
}

test('a drop on the link page produces a real animated GIF, visible to a fresh recipient',async({page,browser,baseURL})=>{
  await page.goto('./')
  await page.locator('#demo').click()
  const network=[]
  page.on('request',r=>{ if(/^https?:/.test(r.url()) && !r.url().endsWith('/sw.js')) network.push(r.url()) })
  expect(await send(page)).toEqual([true,true,true])
  const {url,bytes,src}=await extract(page)
  expect(network).toEqual([])
  expect(url.startsWith(baseURL+'v.html#g=')).toBe(true)
  expect(bytes.length).toBeLessThan(heart.length)
  expect(src).toBe('data:image/gif;base64,'+bytes.toString('base64'))
  const gif=inspect(bytes)
  expect(gif.frames.length).toBeGreaterThanOrEqual(5)
  expect(gif.frames.some(frame=>!frame.equals(gif.frames[0]))).toBe(true)
  expect(gif.duration).toBe(inspect(heart).duration)
  await page.locator('#photo-preview').click()
  await expect(page.locator('#view-image')).toHaveAttribute('src',src)
  await expect(page.locator('#view-size')).toContainText('340 × 340 px')
  await expect(page.locator('#save-media')).toHaveAttribute('download','qr-koumiao-340x340.gif')
  const preview=await download(page,'#save-media')
  checkGifDownload(preview,bytes)
  await page.locator('#viewer-done').click()
  await expect(page.locator('#save-media')).not.toHaveAttribute('href',/.+/)
  await page.locator('.print').click()
  await expect(page.locator('#scan-url')).toHaveValue(url)
  await page.locator('#scan-close').click()
  const recipient=await browser.newContext({locale:'zh-TW',viewport:{width:390,height:844}})
  try {
    const p=await recipient.newPage()
    const requests=[]
    p.on('request',r=>{if(/^https?:/.test(r.url())) requests.push(r.url())})
    await p.goto(url)
    await expect(p.locator('#viewer')).toBeVisible()
    await expect(p.locator('#view-image')).toHaveAttribute('src',src)
    expect(p.url()).toBe(baseURL+'v.html')
    expect(requests.every(u=>u.startsWith(baseURL) && !/[?#]/.test(u))).toBe(true)
    expect(await p.evaluate(()=>JSON.stringify(localStorage))).not.toContain('R0lG')
    const saved=await download(p,'#save-media')
    checkGifDownload(saved,bytes)
    expect(saved.equals(preview)).toBe(true)
    await p.locator('#viewer-done').click()
    await expect(p.locator('#choose-file')).toBeVisible()
  } finally { await recipient.close() }
})

test('offline files generate a public viewer link and recover the GIF from the PNG alone',async({context,page,browserName})=>{
  // WebKit's offline emulation also blocks file: navigation. Block all actual
  // network requests on each engine and assert this test never needs one.
  const network=[]
  await context.route(/^https?:/,route=>{ network.push(route.request().url()); return route.abort('internetdisconnected') })
  if (browserName!=='webkit') await context.setOffline(true)
  await page.goto(offline)
  await page.locator('#media-mode').click()
  await page.locator('#media-file').setInputFiles(asset)
  const {url,data,src,bytes}=await extract(page)
  expect(url).toMatch(/^https:\/\/[^/]+\.github\.io\/.*v\.html#g=/)
  const reader=await context.newPage()
  await reader.goto(offline)
  await reader.locator('#media-mode').click()
  await reader.locator('#qr-file').setInputFiles({name:'qr.png',mimeType:'image/png',buffer:data})
  await expect(reader.locator('#view-image')).toHaveAttribute('src',src)
  await expect(reader.locator('#viewer')).toBeVisible()
  checkGifDownload(await download(reader,'#save-media'),bytes)
  expect(network).toEqual([])
})

test('the same file can switch densities, old links play and a replacement starts in easy mode',async({page,context})=>{
  await page.goto('./')
  await send(page)
  const easy=await extract(page)
  await expect(page.locator('#easy-code')).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('#grid-size')).toContainText(easy.side+' × '+easy.side)
  await page.locator('#detail-code').click()
  const detailed=await extract(page)
  expect(detailed.url).toContain('#p=')
  expect(detailed.side).toBeGreaterThan(easy.side)
  expect(inspect(detailed.bytes).frames.length).toBe(9)
  await expect(page.locator('#detail-code')).toHaveAttribute('aria-pressed','true')
  const recipient=await context.newPage()
  await recipient.goto(detailed.url)
  await expect(recipient.locator('#view-image')).toHaveAttribute('src',detailed.src)
  checkGifDownload(await download(recipient,'#save-media'),detailed.bytes)
  await recipient.close()
  await page.locator('#easy-code').click()
  expect((await extract(page)).url).toBe(easy.url)
  await page.locator('#detail-code').click()
  await expect(page.locator('#packed')).toBeVisible()
  await page.locator('#media-file').setInputFiles('media/demo.gif')
  const next=await extract(page)
  expect(next.url).toContain('#g=')
  expect(next.url).not.toEqual(easy.url)
  expect(next.src).not.toEqual(easy.src)
  await expect(page.locator('#easy-code')).toHaveAttribute('aria-pressed','true')
})

test('truncated and corrupt easy-scan links show an error instead of someone else’s animation',async({page,context})=>{
  await page.goto('./#gif')
  const {url}=await extract(page)
  for(const bad of [url.slice(0,-1),url.slice(0,-1)+(url.endsWith('0')?'1':'0'),url+'1'.repeat(600),url+'X']) {
    const p=await context.newPage()
    await p.goto(bad)
    await expect(p.locator('#media-tip')).toContainText('讀不到小圖')
    await expect(p.locator('#viewer')).toBeHidden()
    await expect(p.locator('#actions')).toBeHidden()
    await p.close()
  }
})

test('very detailed photographs are resized, preserving orientation and aspect',async({page})=>{
  const picture=new PNG({width:360,height:240})
  let state=17
  for(let i=0;i<picture.data.length;i++) {
    state=(state*16807)%2147483647
    picture.data[i]=i%4===3?255:state%256
  }
  await page.goto('./#media')
  await page.locator('#media-file').setInputFiles({name:'details.png',mimeType:'image/png',buffer:PNG.sync.write(picture)})
  await expect(page.locator('#mini')).toHaveAttribute('src',/^data:image\/gif;base64,/)
  await page.locator('#detail-code').click()
  const {url,src,bytes}=await extract(page)
  expect(src.endsWith(bytes.toString('base64'))).toBe(true)
  const [w,h]=await page.locator('#mini').evaluate(el=>[el.naturalWidth,el.naturalHeight])
  expect(w).toBeLessThanOrEqual(96)
  expect(Math.abs(w/1.5-h)).toBeLessThan(1)
  await page.goto(url)
  await expect(page.locator('#view-image')).toHaveAttribute('src',src)
  await expect(page.locator('#toggle-gif')).toBeHidden()
  expect((await download(page,'#save-media')).equals(bytes)).toBe(true)
})

test('a partial-frame GIF preserves transparency, restore-previous and clear-to-background',async({page})=>{
  const out=Buffer.alloc(4096)
  const writer=new GifWriter(out,12,12,{palette:[0xffcc33,0xff0000,0x0000ff,0x00ff00],loop:0})
  writer.addFrame(0,0,12,12,Buffer.alloc(144),{delay:10,disposal:1})
  writer.addFrame(1,1,4,4,Buffer.alloc(16,1),{delay:10,disposal:3})
  const patch=Buffer.alloc(16,2)
  patch[0]=0
  writer.addFrame(6,6,4,4,patch,{delay:12,disposal:2,transparent:0})
  writer.addFrame(3,3,2,2,Buffer.alloc(4,3),{delay:20,disposal:1})
  await page.goto('./')
  await send(page,'paste',[{...asset,buffer:out.subarray(0,writer.end())}])
  const {bytes}=await extract(page)
  const {frames,width,duration}=inspect(bytes)
  const rgb=(i,x,y)=>frames[i].readUIntBE((y*width+x)*4,3)
  expect(frames).toHaveLength(4)
  expect(duration).toBe(52)
  expect(rgb(1,2,2)).toBe(0xff0000)
  expect(rgb(2,2,2)).toBe(0xffcc33)
  expect(rgb(2,6,6)).toBe(0xffcc33)
  expect(rgb(2,7,7)).toBe(0x0000ff)
  expect(rgb(3,7,7)).toBe(0xffffff)
  expect(rgb(3,3,3)).toBe(0x00ff00)
  await page.locator('#photo-preview').click()
  checkGifDownload(await download(page,'#save-media'),bytes)
})

test('a tiny change and finite loop count survive saving even when the browser blocks workers',async({page})=>{
  const data=Buffer.alloc(4096)
  const writer=new GifWriter(data,96,96,{palette:[0xffffff,0xef0922],loop:3})
  writer.addFrame(0,0,96,96,Buffer.alloc(96*96),{delay:10,disposal:1})
  writer.addFrame(0,0,1,1,Buffer.from([1]),{delay:8,disposal:1})
  const source=data.subarray(0,writer.end())
  await page.addInitScript(()=>{
    window.Worker=class { constructor(){ throw new Error('Worker unavailable') } }
  })
  await page.goto('./#p='+source.toString('base64url'))
  const saved=await download(page,'#save-media')
  checkGifDownload(saved,source)
  const {frames}=inspect(saved)
  expect(frames[0].equals(frames[1])).toBe(false)
  expect(frames[1][1]).toBeLessThan(90)
})

test('closing while a GIF is being prepared cancels that download and releases its replacement',async({page})=>{
  await page.goto('./#gif')
  const {bytes}=await extract(page)
  await page.evaluate(()=>{
    const Original=window.Worker
    window.Worker=class extends Original {
      postMessage(job,transfer) {
        if(job.kind==='enlarge'){
          window.Worker=Original
          this.addEventListener('message',()=>{ throw Error('Cancelled job finished') })
          return
        }
        super.postMessage(job,transfer)
      }
      terminate() { window.cancelled=true; super.terminate() }
    }
  })
  const save=page.locator('#save-media')
  await page.locator('#photo-preview').click()
  await expect(save).toHaveAttribute('aria-disabled','true')
  await expect(save).not.toHaveAttribute('href',/.+/)
  await page.locator('#viewer-close').click()
  await page.waitForFunction(()=>window.cancelled)
  await page.locator('#photo-preview').click()
  const file=await download(page,'#save-media')
  checkGifDownload(file,bytes)
  await expect(save).toHaveAttribute('href',/^blob:/)
  await page.locator('#viewer-done').click()
  await expect(save).not.toHaveAttribute('href',/.+/)
})

test('a newer paste or cancellation wins and no old code can be exported',async({page})=>{
  await page.goto('./')
  await send(page)
  await page.evaluate(()=>{
    const data=new DataTransfer()
    data.setData('text/plain','https://example.org/after')
    const event=new Event('paste',{bubbles:true,cancelable:true})
    Object.defineProperty(event,'clipboardData',{value:data})
    document.dispatchEvent(event)
  })
  await page.waitForTimeout(450)
  await expect(page.locator('#caption')).toHaveText('example.org')
  await expect(page.locator('#media-field')).toBeHidden()
  await page.locator('#media-mode').click()
  await page.locator('#try-gif').click()
  await page.evaluate(()=>document.querySelector('#stop-file').click())
  await page.waitForTimeout(350)
  await expect(page.locator('#choose-file')).toBeVisible()
  await expect(page.locator('#code')).toBeHidden()
  await expect(page.locator('#actions')).toBeHidden()
})

test('invalid input and ordinary links cannot masquerade as pictures or leave stale actions',async({page})=>{
  await page.goto('./#gif')
  await expect(page.locator('#packed')).toBeVisible()
  await send(page,'drop',[asset,asset])
  await expect(page.locator('#media-tip')).toContainText('一次')
  for(const buffer of [Buffer.from('<svg onload="alert(1)"/>'),heart.subarray(0,40),Buffer.from('GIF89a')]){
    await page.locator('#media-file').setInputFiles({...asset,buffer})
    await expect(page.locator('#media-tip')).toHaveClass('error')
    await expect(page.locator('#actions')).toBeHidden()
    await expect(page.locator('#code')).toBeHidden()
  }
  await page.goto('./#p='+Buffer.from('<svg/>').toString('base64url'))
  await expect(page.locator('#media-tip')).toContainText('讀不到小圖')
  await expect(page.locator('#viewer')).toBeHidden()
  await page.locator('#link-mode').click()
  await page.locator('#demo').click()
  const ordinary=await download(page,'#download')
  await page.locator('#media-mode').click()
  await page.locator('#qr-file').setInputFiles({name:'url.png',mimeType:'image/png',buffer:ordinary})
  await expect(page.locator('#media-tip')).toHaveClass('error')
  await expect(page.locator('#viewer')).toBeHidden()
})

test('reduced motion starts with a still and preserves the actual animated file',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('./#gif')
  const {src,bytes}=await extract(page)
  expect(src).toMatch(/^data:image\/png/)
  await page.locator('#photo-preview').click()
  await expect(page.locator('#view-image')).toHaveAttribute('src',src)
  checkGifDownload(await download(page,'#save-media'),bytes)
  await page.locator('#toggle-gif').click()
  await expect(page.locator('#view-image')).toHaveAttribute('src','data:image/gif;base64,'+bytes.toString('base64'))
  await page.locator('#toggle-gif').click()
  await expect(page.locator('#view-image')).toHaveAttribute('src',src)
  await page.keyboard.press('Escape')
  await page.locator('#reset-file').click()
  await expect(page.locator('#mini')).not.toHaveAttribute('src',/.+/)
})

test('dropping a large moving GIF on the URL field samples frames and keeps real movement',async({page})=>{
  await page.goto('./')
  const buffer=await readFile('media/demo.gif')
  await page.locator('#url').drop({files:{name:'demo.gif',mimeType:'image/gif',buffer}})
  const {bytes}=await extract(page)
  const gif=inspect(bytes)
  const original=new GifReader(buffer)
  let duration=0
  for (let i=0;i<original.numFrames();i++) duration+=original.frameInfo(i).delay
  expect(gif.duration).toBe(duration)
  expect(gif.frames.length).toBeGreaterThan(1)
  expect(gif.frames.length).toBeLessThan(original.numFrames())
  expect(gif.frames.length).toBeLessThanOrEqual(16)
  expect(Math.max(gif.width,gif.height)).toBeLessThanOrEqual(96)
  await expect(page.locator('#mini-size')).toContainText('→')
  await expect(page.locator('#drop-veil')).toBeHidden()
  await page.locator('#photo-preview').click()
  const saved=await download(page,'#save-media')
  const result=checkGifDownload(saved,bytes)
  expect(result.width).toBe(340)
  expect(result.height).toBeLessThan(340)
  await page.locator('#viewer-done').click()
  await page.locator('#replace-file').click()
  await page.locator('#media-file').setInputFiles(asset)
  await expect(page.locator('#mini-size')).toContainText('9 →')
  await page.locator('#caption').click()
  await expect(page.locator('#scan-view')).toBeVisible()
})

test('GIFs without a visible change are never silently exported as static pictures',async({page})=>{
  const out=Buffer.alloc(4096)
  const writer=new GifWriter(out,16,16,{palette:[0xffcc33,0x334455],loop:0})
  for (let i=0;i<3;i++) writer.addFrame(0,0,16,16,Buffer.alloc(256),{delay:9,disposal:1})
  await page.goto('./#media')
  await page.locator('#choose-file').drop({files:{...asset,buffer:out.subarray(0,writer.end())}})
  await expect(page.locator('#media-tip')).toContainText('看不出動作')
  await expect(page.locator('#code')).toBeHidden()
})

test('touch layouts keep file controls and the enlarged image inside the viewport',async({page})=>{
  await page.goto('./#gif')
  await expect(page.locator('#packed')).toBeVisible()
  await page.evaluate(()=>document.fonts.ready)
  for(const size of [[320,568],[390,844],[667,375],[844,390],[1366,768]]) {
    const [width,height]=size
    await page.setViewportSize({width,height})
    for(const language of ['zh-Hant','en']) {
      if(await page.locator('html').getAttribute('lang')!==language) await page.locator('#language').click()
      const clipped=await page.evaluate(()=>[...document.querySelectorAll('button, .art, h1, #packed, .modes')]
        .filter(el=>el.getClientRects().length)
        .filter(el=>el.getBoundingClientRect().left < -1 || el.getBoundingClientRect().right>innerWidth+1)
        .map(el=>el.id||el.className))
      expect(clipped).toEqual([])
    }
  }
  await page.setViewportSize({width:390,height:844})
  await page.locator('.print').click()
  await expect(page.locator('#scan-image')).toBeInViewport({ratio:.99})
})

test('the recipient sees a smooth large image and can fill the screen without changing the file',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await page.goto('./#gif')
  const {url,src,bytes}=await extract(page)
  await page.goto(url)
  const photo=page.locator('#view-image'), zoom=page.locator('#view-zoom')
  await expect(photo).toHaveAttribute('src',src)
  await expect(photo).toHaveCSS('image-rendering','auto')
  await expect(photo).toBeInViewport({ratio:.99})
  await expect(page.locator('#viewer')).toBeVisible()
  await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.animationName==='enter').map(a=>a.finished)))
  expect((await photo.boundingBox()).width).toBeGreaterThan(330)
  await zoom.click()
  await expect(zoom).toHaveAttribute('aria-pressed','true')
  for (const [width,height] of [[390,844],[320,568],[844,390],[1280,720]]) {
    await page.setViewportSize({width,height})
    await expect(photo).toHaveCSS('object-fit','contain')
    await expect(photo).toBeInViewport({ratio:.99})
    const box=await photo.boundingBox()
    expect(box.width).toBeGreaterThanOrEqual(width-1)
    expect(box.height).toBeGreaterThanOrEqual(height-1)
    await expect(photo).toHaveAttribute('src',src)
  }
  await page.keyboard.press('Escape')
  await expect(zoom).toHaveAttribute('aria-pressed','false')
  await expect(page.locator('#viewer')).toBeVisible()
  await zoom.click()
  await photo.click()
  await expect(zoom).toHaveAttribute('aria-pressed','false')
  checkGifDownload(await download(page,'#save-media'),bytes)
})
