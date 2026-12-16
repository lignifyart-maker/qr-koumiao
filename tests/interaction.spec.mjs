import {test, expect} from '@playwright/test'
import jsQR from 'jsqr'
import {PNG} from 'pngjs'

// All clipboard and OS-share simulations use an isolated in-page buffer.
const first='https://example.com/a?tag=貓#part'
const second='https://example.org/next?theme=orange%2Fwhite'
const failures = new WeakMap()
test.beforeEach(async({page})=>{
  const errors=[]
  failures.set(page,errors)
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(({first})=>{
    window.sounds=[]
    window.links=[]
    window.items=[]
    window.nextLink=first
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      readText:async()=>window.nextLink,
      writeText:async text=>window.links.push(text),
      write:async items=>{ window.items=items },
    }})
    if(!window.ClipboardItem) window.ClipboardItem=class {
      constructor(stash){this.stash=stash}
      async getType(name){return await this.stash[name]}
    }
    if(window.AudioBufferSourceNode) {
      const realStart=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...args){
        window.sounds.push(this.buffer?.duration)
        return realStart.apply(this,args)
      }
    }
  },{first})
})
test.afterEach(async({page})=>expect(failures.get(page)).toEqual([]))

test('timeline at 0/115/180/230 ms, end pose, no dim pixels in the actual canvas', async({page})=>{
  await page.goto('./')
  const evidence=await page.evaluate(()=>{
    document.getElementById('demo').click()
    const canvas=document.getElementById('code')
    const art=document.getElementById('art')
    const sequence=art.getAnimations({subtree:true}).filter(a=>a.effect.getTiming().duration<=444)
    const printed=[0,115,180,230,320].map(time=>{
      sequence.forEach(a=>{ a.pause(); a.currentTime=time })
      const opacity=sel=>Number(getComputedStyle(document.querySelector(sel)).opacity)
      return [opacity('#code'),opacity('.paw-a .rays'),opacity('.paw-b .rays')]
    })
    const buf=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
    return {printed,binary:buf.every(i=>i===0||i===255)}
  })
  expect(evidence.printed).toEqual([[.32,1,0],[.6,0,1],[.82,1,0],[1,1,1],[1,0,0]])
  expect(evidence.binary).toBe(true)
})
test('paste button replaces the address; copy is a real QR PNG and has confirmation', async({page})=>{
  await page.goto('./')
  await page.locator('#paste').click()
  await expect(page.locator('#url')).toHaveValue(first)
  await page.evaluate(value=>window.nextLink=value,second)
  await page.locator('#paste').click()
  await page.locator('#copy').click()
  await expect(page.locator('#copy')).toHaveText('已複製')
  const bytes=await page.evaluate(async()=>Array.from(new Uint8Array(await(await window.items[0].getType('image/png')).arrayBuffer())))
  const png=PNG.sync.read(Buffer.from(bytes))
  expect(jsQR(new Uint8ClampedArray(png.data),png.width,png.height)?.data).toBe(second)
  await page.locator('#clear').click()
  await expect(page.locator('#url')).toHaveValue('')
  await expect(page.locator('#actions')).toBeHidden()
  await expect(page.locator('#code')).toBeHidden()
})
test('declined clipboard request, editing during a prompt and interrupted copy',async({page})=>{
  await page.goto('./')
  await page.evaluate(()=>{navigator.clipboard.readText=()=>Promise.reject(new DOMException('blocked','NotAllowedError'))})
  await page.locator('#paste').click()
  await expect(page.locator('#notice')).toContainText('長按')
  await page.evaluate(()=>{navigator.clipboard.readText=()=>new Promise(resolve=>window.pendingRead=resolve)})
  await page.locator('#paste').click()
  await page.locator('#url').fill(second)
  await page.evaluate(v=>window.pendingRead(v),first)
  await expect(page.locator('#url')).toHaveValue(second)
  await page.evaluate(()=>navigator.clipboard.write=async()=>{throw new Error('clipboard disabled')})
  await page.locator('#copy').click()
  await expect(page.locator('#notice')).toContainText('SVG')
  await expect(page.locator('#copy')).not.toHaveClass(/done/)
})
test('plain typing stays quiet, rapid pastes cancel prior visual and audio responses',async({page,browserName})=>{
  await page.goto('./')
  await page.locator('#url').pressSequentially('example.org')
  await expect(page.locator('#code')).toBeVisible()
  expect(await page.evaluate(()=>window.sounds)).toEqual([])
  const live=await page.evaluate(([a,b])=>{
    for(const url of [a,b,a,b]){
      const event=new Event('paste',{bubbles:true,cancelable:true})
      Object.defineProperty(event,'clipboardData',{value:{getData:()=>url}})
      document.dispatchEvent(event)
    }
    return document.getElementById('code').getAnimations().length
  },[first,second])
  expect(live).toBe(1)
  await expect(page.locator('#url')).toHaveValue(second)
  await expect(page.locator('#caption')).toHaveText('example.org')
  await expect(page.locator('#code')).toHaveCSS('opacity','1')
  if(browserName==='chromium'){
    const stamps=await page.evaluate(()=>window.sounds)
    expect(stamps.length).toBe(4)
    for (const stamp of stamps) expect(stamp).toBeCloseTo(.392,3)
  }
})
test('reduced motion + muted preference + language survive reload, not URL history',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('./')
  await page.locator('#sound').click()
  await page.locator('#language').click()
  await page.locator('#demo').click()
  await expect(page.locator('html')).toHaveAttribute('lang','en')
  expect(await page.evaluate(()=>document.getElementById('art').getAnimations({subtree:true}).length)).toBe(0)
  expect(await page.evaluate(()=>window.sounds)).toEqual([])
  await page.reload()
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','false')
  await expect(page.locator('html')).toHaveAttribute('lang','en')
  await expect(page.locator('#url')).toHaveValue('')
  await page.locator('#paste').click()
  expect(await page.evaluate(()=>window.sounds)).toEqual([])
})
test('native file-share path, cancellation and fallback with copy link',async({page})=>{
  await page.goto('./')
  await page.evaluate(()=>{
    Object.defineProperty(navigator,'canShare',{value:({files})=>files[0].type==='image/png',configurable:true})
    Object.defineProperty(navigator,'share',{value:async({files})=>{ window.shared=files[0]; throw new DOMException('cancel','AbortError') },configurable:true})
  })
  await page.locator('#url').fill(first)
  await page.locator('#share').click()
  await expect.poll(()=>page.evaluate(()=>window.shared?.name)).toBe('qr-koumiao.png')
  await expect(page.locator('#scan-view')).toBeHidden()
  await expect(page.locator('#notice')).toBeHidden()
  await page.evaluate(()=>Object.defineProperty(navigator,'canShare',{value:()=>false}))
  await page.locator('#share').click()
  await page.locator('#copy-link').click()
  expect(await page.evaluate(()=>window.links)).toEqual([first])
})
test('a browser install offer is consumed only by the dedicated install action', async({page})=>{
  await page.goto('./')
  await page.evaluate(()=>{
    window.installCount=0
    const event=new Event('beforeinstallprompt',{cancelable:true})
    event.prompt=async()=>{window.installCount++}
    window.dispatchEvent(event)
  })
  await page.locator('#guide').click()
  await expect(page.locator('#install')).toBeVisible()
  expect(await page.evaluate(()=>window.installCount)).toBe(0)
  await page.locator('#install').click()
  await expect(page.locator('#install')).toBeHidden()
  expect(await page.evaluate(()=>window.installCount)).toBe(1)
})

test.describe('phone interaction',()=>{
  test.use({hasTouch:true,deviceScaleFactor:2,viewport:{width:390,height:844}})
  test('one touch to paste, one to enlarge, one to clear',async({page,browserName})=>{
    await page.goto('./')
    await page.locator('#paste').tap()
    await expect(page.locator('#url')).toHaveValue(first)
    await expect(page.locator('#code')).toBeVisible()
    if(browserName==='chromium') {
      expect((await page.evaluate(()=>window.sounds))[0]).toBeCloseTo(.392,3)
    }
    await page.locator('.print').tap()
    await expect(page.locator('#scan-url')).toHaveValue(first)
    await page.locator('#scan-close').tap()
    await page.locator('#clear').tap()
    await expect(page.locator('#url')).toHaveValue('')
    await expect(page.locator('#code')).toBeHidden()
  })
})

for(const [width,height] of [[320,568],[375,667],[390,844],[412,915],[432,768],[667,375],[768,1024],[844,390],[1366,768]]){
  test('no horizontal overflow or hidden controls at '+width+'×'+height, async({page})=>{
    await page.setViewportSize({width,height})
    await page.goto('./')
    await page.evaluate(()=>document.fonts.ready)
    for(const lang of ['zh-Hant','en']){
      if(lang==='en') await page.locator('#language').click()
      await page.locator('#url').fill('')
      await page.locator('#demo').click()
      const result=await page.evaluate(()=>{
        const controls=[...document.querySelectorAll('button, .art, h1, #field, header a')].filter(el=>el.getClientRects().length)
        const fits=controls.every(el=>{
          const r=el.getBoundingClientRect()
          return r.left>=-1 && r.right<=innerWidth+1
        })
        return {fits, scroll:document.documentElement.scrollWidth<=innerWidth}
      })
      expect(result).toEqual({fits:true,scroll:true})
      await page.locator('#more').click()
      await expect(page.locator('#formats')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.locator('#formats')).toBeHidden()
      await page.locator('#guide').click()
      for(const id of ['ios','android','desktop']){
        await page.locator('[data-os="'+id+'"]').click()
        await expect(page.locator('[data-for="'+id+'"]')).toBeVisible()
      }
      await page.locator('#close').click()
    }
  })
}
