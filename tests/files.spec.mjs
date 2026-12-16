import { test, expect } from '@playwright/test'
import { crc32, deflateRawSync } from 'node:zlib'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { GifReader } from 'omggif'
import { PNG } from 'pngjs'
import jsQR from 'jsqr'
import { readCard, packCard } from '../src/file-card.ts'
import { listenAt, stopServing } from '../scripts/serve.mjs'

const standalone = pathToFileURL('release/qr-koumiao.html').href
const asset = (name,data,mimeType='application/octet-stream') => ({name,buffer:Buffer.from(data),mimeType})
const errors=new WeakMap()
test.beforeEach(({page})=>{
  const caught=[]
  errors.set(page,caught)
  page.on('pageerror',e=>caught.push(e.message))
})
test.afterEach(({page})=>expect(errors.get(page)).toEqual([]))

async function code(page) {
  await expect(page.locator('#code')).toBeVisible({timeout:10000})
  const png=await page.locator('#code').evaluate(el=>el.toDataURL().split(',')[1])
  const img=PNG.sync.read(Buffer.from(png,'base64'))
  const qr=jsQR(new Uint8ClampedArray(img.data),img.width,img.height,{inversionAttempts:'dontInvert'})
  expect(qr).toBeTruthy()
  expect(qr.version).toBeLessThanOrEqual(10)
  return {url:qr.data,png:Buffer.from(png,'base64')}
}
async function input(page,file){
  await page.locator('#media-file').setInputFiles(file)
  await expect(page.locator('#packed')).toBeVisible({timeout:10000})
  return code(page)
}
function card(url){
  expect(url).toMatch(/^https?:\/\/[^#]+\/f\.html#f=[1-9]\d+$/)
  return readCard(url.split('#f=')[1])
}
async function saved(page){
  await expect(page.locator('#save-media')).toHaveAttribute('href',/^blob:/)
  const wait=page.waitForEvent('download')
  await page.locator('#save-media').click()
  const file=await wait
  const bytes=await readFile(await file.path())
  const reader=new GifReader(bytes)
  expect(file.suggestedFilename()).toBe('qr-koumiao-'+reader.width+'x'+reader.height+'.gif')
  expect(Math.max(reader.width,reader.height)).toBe(340)
  expect(reader.numFrames()).toBeGreaterThan(1)
  return {reader,bytes}
}

// Small, synthetic documents. All bytes, including the ZIP directory and
// PDF cross-reference table, are built here and never fetched from a site.
function zip(entries){
  const data=[],directory=[]
  let at=0
  for(const [path,contents] of entries) {
    const name=Buffer.from(path),raw=Buffer.from(contents),z=deflateRawSync(raw)
    const entry=Buffer.alloc(30),table=Buffer.alloc(46)
    entry.writeUInt32LE(0x04034b50)
    entry.writeUInt16LE(20,4)
    entry.writeUInt16LE(8,8)
    entry.writeUInt32LE(crc32(raw),14)
    entry.writeUInt32LE(z.length,18)
    entry.writeUInt32LE(raw.length,22)
    entry.writeUInt16LE(name.length,26)
    table.writeUInt32LE(0x02014b50)
    table.writeUInt16LE(20,4)
    entry.copy(table,6,4)
    table.writeUInt32LE(at,42)
    data.push(entry,name,z);directory.push(table,name)
    at+=entry.length+name.length+z.length
  }
  const end=Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(entries.length,8)
  end.writeUInt16LE(entries.length,10)
  end.writeUInt32LE(Buffer.concat(directory).length,12)
  end.writeUInt32LE(at,16)
  return Buffer.concat([...data,...directory,end])
}
function pdf() {
  const text='BT /F1 18 Tf 18 100 Td (A walk in the park) Tj ET'
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 310 190] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length '+text.length+' >>\nstream\n'+text+'\nendstream']
  let file='%PDF-1.4\n',xref='xref\n0 6\n0000000000 65535 f \n'
  for (let i=0;i<objects.length;i++){
    xref+=String(file.length).padStart(10,'0')+' 00000 n \n'
    file+=i+1+' 0 obj\n'+objects[i]+'\nendobj\n'
  }
  return file+xref+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+file.length+'\n%%EOF'
}
function wav() {
  const buf=Buffer.alloc(8044)
  buf.write('RIFF');buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8)
  buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22)
  buf.writeUInt32LE(8000,24);buf.writeUInt32LE(8000,28)
  buf.writeUInt16LE(1,32);buf.writeUInt16LE(8,34);buf.write('data',36);buf.writeUInt32LE(8000,40)
  for(let i=0;i<8000;i++)buf[i+44]=128+Math.floor(120*Math.sin(i*.04)*i/8000)
  return buf
}
test('dragged links remain direct and text files stay inert, with no outbound requests',async({page,context,baseURL})=>{
  await page.goto('./#media')
  await page.evaluate(()=>document.fonts.ready)
  const requests=[]
  context.on('request',r=>{if(/^https?:/.test(r.url())) requests.push(r.url())})
  const link='https://example.org/keep?order=z&a=1#part'
  await page.evaluate(link=>{
    const transfer=new DataTransfer()
    transfer.setData('text/uri-list','# link\r\n'+link+'\r\n')
    const event=new Event('drop',{bubbles:true,cancelable:true})
    Object.defineProperty(event,'dataTransfer',{value:transfer})
    document.querySelector('main').dispatchEvent(event)
  },link)
  expect((await code(page)).url).toBe(link)
  const text='會議摘要\nhttps://example.invalid/demo\n<b>不可點擊</b>'
  await page.locator('main').drop({files:asset('private-name.txt',text,'text/plain')})
  const {url}=await code(page)
  expect(card(url)).toEqual({kind:'text',label:'TXT',pages:[text]})
  expect(url.startsWith(baseURL+'f.html#f=')).toBe(true)
  const recipient=await context.newPage()
  await recipient.goto(url)
  await expect(recipient.locator('#viewer')).toBeVisible()
  await expect(recipient.locator('#view-excerpt')).toHaveText(text)
  await expect(recipient.locator('#view-excerpt *')).toHaveCount(0)
  expect(new URL(recipient.url()).hash).toBe('')
  const {reader}=await saved(recipient)
  expect(reader.width).toBe(340)
  expect(reader.height).toBe(340)
  const storage=await recipient.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))
  expect(storage).not.toContain('example.invalid')
  expect(requests.every(url=>url.startsWith(baseURL) && !/[?#]/.test(url))).toBe(true)
  await recipient.close()
})

test('info only is available before selection, reads zero bytes and excludes filename and excerpt',async({page})=>{
  await page.goto('./#media')
  await page.locator('#info-only').check()
  await page.evaluate(()=>{
    window.reads=0
    for(const method of ['arrayBuffer','text','slice','stream']){
      const original=File.prototype[method]
      File.prototype[method]=function(...args){ window.reads++; return original.apply(this,args) }
    }
  })
  const file=asset('not-for-display.txt','keep this out')
  const info={kind:'file',label:'TXT',size:file.buffer.length}
  expect(card((await input(page,file)).url)).toEqual(info)
  expect(await page.evaluate(()=>window.reads)).toBe(0)
  await page.locator('#info-only').uncheck()
  expect(card((await code(page)).url)).toEqual({kind:'text',label:'TXT',pages:['keep this out']})
  await page.locator('#info-only').check()
  expect(card((await code(page)).url)).toEqual(info)
  await page.locator('#reset-file').click()
  await expect(page.locator('#actions')).toBeHidden()
  await expect(page.locator('#mini')).not.toHaveAttribute('src',/./)
  await expect(page.locator('#info-only')).toBeChecked()
})

test('unsupported, protected-looking and malformed files fall back to a type and byte count',async({page})=>{
  await page.goto('./#media')
  for (const f of [
    asset('handle.html','<a>example</a>'),asset('private.svg','<svg/>'),asset('program.exe',[0,1,2,3]),
    asset('confidential.pdf','%PDF-incomplete'),asset('broken.docx','PK'),asset('secret.txt','密碼：勿放入預覽'),
    asset('empty.dat',''),asset('binary.txt',[0,1,2,3]),asset('private.unknownext','example'),asset('credentials.json','{"test":true}'),
    asset('macro.docx',zip([['word/document.xml','<p><t>test</t></p>'],['word/vbaProject.bin','none']]))
  ]) {
    const payload=card((await input(page,f)).url)
    expect(payload).toEqual({kind:'file',label:f.name.endsWith('.unknownext')?'FILE':f.name.split('.').at(-1).toUpperCase(),size:f.buffer.length})
  }
})

test('Office, OpenDocument, CSV and ZIP carry bounded summaries without notes, hidden rows or filenames',async({page})=>{
  await page.goto('./#media')
  const samples=[
    ['docx',zip([['word/document.xml','<doc><p><t>貓咪野餐</t></p><p><r><vanish/><t>secret</t></r></p></doc>']]),'text',['貓咪野餐']],
    ['pptx',zip([['ppt/slides/slide2.xml','<s><p><t>第二張</t></p></s>'],['ppt/slides/slide1.xml','<s><p><t>第一張</t></p></s>'],
       ['ppt/notesSlides/notesSlide1.xml','<p><t>secret</t></p>'],['ppt/slides/slide3.xml','<s show="0"><p><t>hidden</t></p></s>']]),'slides',['第一張','第二張']],
    ['xlsx',zip([['xl/workbook.xml','<book xmlns:r="test"><sheet r:id="id1"/></book>'],
       ['xl/_rels/workbook.xml.rels','<rels><Relationship Id="id1" Target="worksheets/sheet1.xml"/></rels>'],
       ['xl/sharedStrings.xml','<strings><si><t>奶茶</t></si></strings>'],
       ['xl/worksheets/sheet1.xml','<tab><row hidden="1"><c><v>secret</v></c></row><row><c t="s"><v>0</v></c><c><v>60</v></c><c><f>1+1</f><v>2</v></c></row></tab>']]),'table',['奶茶 | 60']],
    ['odt',zip([['content.xml','<doc><p>星期天</p></doc>']]),'text',['星期天']],
    ['odp',zip([['content.xml','<doc><page><p>公開標題</p><notes><p>個人備忘</p></notes></page></doc>']]),'slides',['公開標題']],
    ['csv','行程,費用\n火車,50','table',['行程 | 費用\n火車 | 50']],
    ['zip',zip([['private.txt','1'],['private/memo.txt','2'],['.dotfile',''],['cat.jpg','3']]),'archive',['TXT × 2\nJPG × 1']]
  ]
  for(const [ext,data,kind,pages] of samples) {
    const result=card((await input(page,asset('私密.'+ext,data))).url)
    expect(result).toEqual({kind,label:ext.toUpperCase(),pages})
  }
})

test('website and standalone can extract a PDF and read the saved QR offline',async({page,context,browserName})=>{
  for(const app of ['./#media',standalone+'#media']){
    await page.goto(app)
    if(app.startsWith('file:') && browserName!=='webkit') await context.setOffline(true)
    const {url,png}=await input(page,asset('my-notes.pdf',pdf(),'application/pdf'))
    expect(card(url)).toEqual({kind:'slides',label:'PDF',pages:['A walk in the park']})
    if(app.startsWith('file:'))expect(url).toMatch(/^https:\/\/[^/]+\.github\.io\//)
    await page.locator('#qr-file').setInputFiles(asset('printed.png',png,'image/png'))
    await expect(page.locator('#viewer')).toBeVisible()
    await expect(page.locator('#view-excerpt')).toHaveText('A walk in the park')
    const {reader}=await saved(page)
    expect(reader.height).toBe(340)
    await page.locator('#viewer-done').click()
  }
})

const testPDF=()=>asset('my-notes.pdf',pdf(),'application/pdf')
const pdfCard={kind:'slides',label:'PDF',pages:['A walk in the park']}
const pdfInfo={kind:'file',label:'PDF',size:testPDF().buffer.length}
const hasReader=()=>caches.match('./pdf-reader.js').then(Boolean)

test('PDF reader loads only on the first content preview and works after an offline reload',async({page})=>{
  const server=await listenAt(0)
  const home='http://127.0.0.1:'+server.address().port+'/qr-koumiao/'
  const requests=[]
  server.on('request',req=>requests.push(req.method+' '+req.url))
  try {
    await page.goto(home+'#gif')
    await page.waitForFunction(()=>!!navigator.serviceWorker?.controller)
    await expect(page.locator('#packed')).toBeVisible()
    const gif=await code(page)
    await page.goto(gif.url)
    await expect(page.locator('#viewer')).toBeVisible()
    await page.locator('#viewer-done').click()
    await page.locator('#info-only').check()
    const info=await input(page,testPDF())
    expect(card(info.url)).toEqual(pdfInfo)
    await page.goto(info.url)
    await expect(page.locator('#viewer')).toBeVisible()
    await page.locator('#viewer-done').click()
    expect(card((await input(page,asset('broken.pdf','not a PDF'))).url).kind).toBe('file')
    expect(await page.evaluate(hasReader)).toBe(false)
    expect(requests.some(r=>r.includes('pdf-reader.js'))).toBe(false)

    expect(card((await input(page,testPDF())).url)).toEqual(pdfCard)
    expect(await page.evaluate(hasReader)).toBe(true)
    expect(card((await input(page,testPDF())).url)).toEqual(pdfCard)
    expect(requests.filter(r=>r.includes('pdf-reader.js'))).toEqual(['GET /qr-koumiao/pdf-reader.js'])
    expect(requests.every(r=>r.startsWith('GET /qr-koumiao/') && !/[?#]/.test(r))).toBe(true)
  } finally { await stopServing(server) }
  await page.reload()
  expect(card((await input(page,testPDF())).url)).toEqual(pdfCard)
})

test('first PDF offline gives a private info card and works on retry after reconnecting',async({page})=>{
  const server=await listenAt(0)
  const port=server.address().port
  try {
    await page.goto('http://127.0.0.1:'+port+'/qr-koumiao/#media')
    await page.waitForFunction(()=>!!navigator.serviceWorker?.controller)
  } finally { await stopServing(server) }
  expect(card((await input(page,testPDF())).url)).toEqual(pdfInfo)
  await expect(page.locator('#media-tip')).toContainText('請連線後再選一次')
  expect(await page.evaluate(hasReader)).toBe(false)
  const back=await listenAt(port)
  try {
    expect(card((await input(page,testPDF())).url)).toEqual(pdfCard)
    expect(await page.evaluate(hasReader)).toBe(true)
    await expect(page.locator('#media-tip')).not.toContainText('請連線後再選一次')
  } finally { await stopServing(back) }
})

test('a PDF opened before service worker activation remains available offline',async({page})=>{
  const server=await listenAt(0)
  try {
    await page.addInitScript(()=>{
      const sw=navigator.serviceWorker
      const register=sw.register.bind(sw)
      const wait=new Promise(resolve=>{window.startInstall=resolve})
      sw.register=(...args)=>wait.then(()=>register(...args))
    })
    await page.goto('http://127.0.0.1:'+server.address().port+'/qr-koumiao/#media')
    expect(card((await input(page,testPDF())).url)).toEqual(pdfCard)
    expect(await page.evaluate(hasReader)).toBe(false)
    await page.evaluate(()=>window.startInstall())
    await page.waitForFunction(()=>!!navigator.serviceWorker?.controller)
    await expect.poll(()=>page.evaluate(hasReader)).toBe(true)
  } finally { await stopServing(server) }
  await page.reload()
  expect(card((await input(page,testPDF())).url)).toEqual(pdfCard)
})

test('an upgrade keeps only matching app assets and an identical previously cached PDF reader',async({page})=>{
  const server=await listenAt(0)
  const home='http://127.0.0.1:'+server.address().port+'/qr-koumiao/'
  try {
    await page.goto(home+'licenses.txt')
    await page.evaluate(async home=>{
      const previous=await caches.open('qr-koumiao:'+home+':old')
      await previous.add(home+'pdf-reader.js')
      await previous.put(home+'app.js',new Response('old script'))
      await previous.put(home+'no-longer-used.js',new Response('unused'))
      await caches.open('another-project')
    },home)
    const hits=[]
    server.on('request',req=>hits.push(req.url))
    // Install in the client that created the old cache. An ephemeral WebKit
    // context can discard a cache when its only client navigates away.
    await page.evaluate(async()=>{await navigator.serviceWorker.register('./sw.js')})
    await page.waitForFunction(()=>!!navigator.serviceWorker?.controller)
    const keys=await page.evaluate(()=>caches.keys())
    expect(keys).toContain('another-project')
    expect(keys).not.toContain('qr-koumiao:'+home+':old')
    expect(await page.evaluate(hasReader)).toBe(true)
    expect(await page.evaluate(()=>caches.match('./no-longer-used.js').then(Boolean))).toBe(false)
    expect(hits).not.toContain('/qr-koumiao/pdf-reader.js')
  } finally { await stopServing(server) }
  await page.goto(home)
  expect(card((await input(page,testPDF())).url)).toEqual(pdfCard)
})

test('photos make proportional animated downloads and PCM audio makes only a silent waveform',async({page,context})=>{
  await page.goto('./#media')
  const picture=new PNG({width:90,height:60})
  for(let i=0;i<picture.data.length;i+=4){
    picture.data[i]=i%255;picture.data[i+1]=110;picture.data[i+2]=220;picture.data[i+3]=255
  }
  const {url}=await input(page,asset('vacation.png',PNG.sync.write(picture),'image/png'))
  expect(url).toContain('f.html#s=')
  const recipient=await context.newPage()
  await recipient.goto(url)
  const {reader}=await saved(recipient)
  expect(reader.width).toBe(340)
  expect(Math.abs(reader.height-340/1.5)).toBeLessThan(8)
  await recipient.close()
  const value=card((await input(page,asset('recording.wav',wav(),'audio/wav'))).url)
  expect(value.kind).toBe('wave')
  expect(value.seconds).toBe(1)
  expect(value.peaks).toHaveLength(48)
  expect(value.peaks[47]).toBeGreaterThan(value.peaks[0])
  await page.locator('#photo-preview').click()
  await expect(page.locator('#view-text')).toBeHidden()
  expect((await saved(page)).reader.numFrames()).toBe(6)
})

test('corrupt and oversized fragments cannot display stale content and long excerpts fit one code',async({page})=>{
  await page.goto('./#media')
  const {url}=await input(page,asset('notes.md','一段很長的文字'.repeat(160)))
  const result=card(url)
  expect(result.pages[0].length).toBeLessThan(50)
  expect(result.pages[0]).not.toContain('\ufffd')
  for(const fragment of ['f='+url.split('=')[1].slice(0,-1),'f='+'3'.repeat(605),'s=123','f=bad']) {
    await page.goto('./f.html#'+fragment)
    // Wait for this hashchange, as the previous fragment also left an error.
    await expect(page).toHaveURL(/\/f\.html$/)
    await expect(page.locator('#media-tip')).toHaveClass('error')
    await expect(page.locator('#viewer')).toBeHidden()
    await expect(page.locator('#actions')).toBeHidden()
  }
})

test('reduced motion, narrow displays and a blocked worker still allow reviewing every page and saving the GIF',async({page})=>{
  await page.setViewportSize({width:320,height:600})
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.addInitScript(()=>{window.Worker=class { constructor(){throw Error('disabled')} }})
  const pages=['小小旅行','第一站','看夕陽']
  const encoded=packCard({kind:'slides',label:'PPTX',pages},155)
  await page.goto('./f.html#f='+encoded)
  await expect(page.locator('#view-image')).toHaveAttribute('src',/^data:image\/png;/)
  await page.locator('#view-text summary').click()
  await expect(page.locator('#view-excerpt')).toHaveText(pages.join('\n\n'))
  expect(await page.evaluate(()=>document.querySelector('#viewer').scrollWidth<=document.querySelector('#viewer').clientWidth+1)).toBe(true)
  expect((await saved(page)).reader.numFrames()).toBe(3)
})
