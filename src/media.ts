import { GifReader } from 'omggif'
import { MAX_BYTES } from './qr'
import { digits, restoreGif } from './compact'
import { enlargeGif, renderGif, type GifResult } from './gif'
import { drawCard, fileCard, packCard, readCard, type Card } from './file-card'
import { animatePhoto, imageSample, localMediaType, sampleMedia, type Samples } from './file-media'
import { documentCard, isDocument } from './documents'
import { pdfPreview } from './pdf-reader'
import type { MediaJob } from './media-worker'

declare const PUBLIC_HOME: string
declare const MEDIA_WORKER: string
declare const SAMPLE_GIF: string

export type Pocket = {
  src: string; payload: string; format: string; width: number; height: number
  frames: number; originalFrames: number; bytes: number
  still: string; card?:Card; ready?:boolean; source?:'photo'|'video'|'gif'|'scan'
  readerUnavailable?:boolean
}
const home = location.protocol === 'file:' ? PUBLIC_HOME : new URL('./',location.href).href
const prefix = home + '#p='
const gifPrefix = home + 'v.html#g='
const cardPrefix = home + 'f.html#f='
const stillPrefix = home + 'f.html#s='
// Version 10-M fits 213 bytes. Reserve the second segment header and the
// small rounding overhead for numeric mode. 155 bytes are at most 374 digits.
const gifLimit = Math.min(155,213-new TextEncoder().encode(gifPrefix).length-3)
// Stay below 2,000 ASCII characters even at full resolution. Leave room for
// the actual viewer address, including when the app is hosted in a subfolder.
const limit = Math.floor((Math.min(2000, MAX_BYTES) - new TextEncoder().encode(prefix).length) * 3 / 4)
const maxFile = 32 * 1024 * 1024
const from64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
function base64(bytes: Uint8Array) {
  let output=''
  for (let i=0;i<bytes.length;i+=24576) output+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)))
  return output
}
export const sample = () => new File([from64(SAMPLE_GIF)],'paw.gif',{type:'image/gif'})

function run<T>(job: MediaJob, signal: AbortSignal) {
  return new Promise<T>((resolve,reject) => {
    if (signal.aborted) return reject(Error('cancelled'))
    const url = URL.createObjectURL(new Blob([MEDIA_WORKER],{type:'text/javascript'}))
    let worker: Worker
    try { worker = new Worker(url) }
    catch { URL.revokeObjectURL(url); reject(Error('worker')); return }
    function finish() {
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      worker.terminate()
      URL.revokeObjectURL(url)
    }
    function cancel() { finish(); reject(Error('cancelled')) }
    const timer = window.setTimeout(() => { finish(); reject(Error('large')) },20000)
    signal.addEventListener('abort',cancel,{once:true})
    worker.onmessage = event => {
      finish()
      if (event.data.error) reject(Error(event.data.error))
      else resolve(event.data.result)
    }
    worker.onerror = e => { e.preventDefault(); finish(); reject(Error('worker')) }
    worker.postMessage(job,[job.data.buffer as ArrayBuffer])
  })
}

export async function gifDownload(p: Pocket, signal: AbortSignal) {
  const decode = () => from64(p.src.slice(p.src.indexOf(',')+1))
  if (p.ready) return {blob:new Blob([decode()],{type:'image/gif'}),width:p.width,height:p.height}
  const {bytes,width,height} = await run<ReturnType<typeof enlargeGif>>({kind:'enlarge',data:decode()},signal)
    .catch(error=>{
      // Some embedded viewers prohibit blob workers. This path is bounded
      // by the same 96 px, 16-frame limit as the worker.
      if (signal.aborted || error.message!=='worker') throw error
      return enlargeGif(decode())
    })
  return {blob:new Blob([bytes],{type:'image/gif'}),width,height}
}

function kind(s: string) {
  if (s.startsWith('GIF89a') || s.startsWith('GIF87a')) return 'gif'
  if (s.startsWith('\x89PNG\r\n\x1a\n') && s.slice(12,16) === 'IHDR') return 'png'
  if (s.startsWith('RIFF') && s.slice(8,12) === 'WEBP') return 'webp'
  if (s.startsWith('\xff\xd8\xff')) return 'jpeg'
  throw Error('format')
}
function jpegSize(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  for (let i=2; i+8<bytes.length && bytes[i]===255;) {
    if (bytes[i+1]===255) { i++; continue }
    if ([192,193,194].includes(bytes[i+1])) return [view.getUint16(i+7),view.getUint16(i+5)]
    const size = view.getUint16(i+2)
    if (bytes[i+1]===218 || size<2) break
    i += size+2
  }
  throw Error('invalid')
}
function pngSize(data: Uint8Array) {
  const view = new DataView(data.buffer,data.byteOffset,data.byteLength)
  for (let i=8; i+12<=data.length; i+=12+view.getUint32(i)) {
    if (view.getUint32(i+4)===0x6163544c) throw Error('animated')
    if (view.getUint32(i+4)===0x49444154) break
  }
  return [view.getUint32(16),view.getUint32(20)]
}
async function load(src: string) {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}

// Render the validated drawing instructions, never the dropped document.
// The same code path runs on both sides so the sender can review the result.
async function renderPreview(payload:string, type:string, value:string, signal:AbortSignal):Promise<Pocket> {
  const card = type==='f' ? readCard(value) : undefined
  const draw = () => card ? drawCard(card) : animatePhoto(restoreGif(value))
  const samples = draw()
  const {width,height,delays} = samples
  const canvas = document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const first=new Uint8ClampedArray(samples.data.buffer as ArrayBuffer,0,width*height*4)
  canvas.getContext('2d')!.putImageData(new ImageData(first,width,height),0,0)
  const still=canvas.toDataURL()
  const {bytes}=await run<ReturnType<typeof renderGif>>({kind:'render',...samples},signal).catch(error=>{
    if (signal.aborted || error.message!=='worker') throw error
    return renderGif(samples.data.byteLength ? samples.data : draw().data,width,height,delays)
  })
  return {payload,card,still,width,height,format:'gif',ready:true,frames:delays.length,originalFrames:delays.length,
    bytes:bytes.length,src:'data:image/gif;base64,'+base64(bytes)}
}

// Never navigate to a decoded URL or insert it into HTML. Support older
// links as well as the new compact file and photo formats.
export async function unpack(payload: string, signal=new AbortController().signal): Promise<Pocket> {
  if (payload.length > MAX_BYTES) throw Error('code')
  const preview = /^https?:\/\/[^#\s]+#([fs])=([0-9]{1,600})$/.exec(payload)
  if (preview) return renderPreview(payload,preview[1],preview[2],signal)
  const old = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(payload)
  const code = /^https?:\/\/[^#\s]+#p=([\w-]+)$/.exec(payload)?.[1]
  const compact = /^https?:\/\/[^#\s]+#g=([0-9]{1,600})$/.exec(payload)?.[1]
  if (!old && !code && !compact) throw Error('code')
  const bytes = compact ? restoreGif(compact) : from64(old ? old[2] : code!.replace(/-/g,'+').replace(/_/g,'/'))
  const raw = String.fromCharCode(...bytes)
  const format = kind(raw)
  if (old && old[1]!==format) throw Error('code')
  let w: number, h: number, frames = 1
  if (format==='gif') {
    const gif = new GifReader(bytes)
    w = gif.width
    h = gif.height
    frames = gif.numFrames()
    if (!frames || frames > 16 || bytes[bytes.length-1] !== 59) throw Error('code')
    for (let i=0; i<frames; i++) {
      const f = gif.frameInfo(i)
      if (!f.width || !f.height || f.x+f.width>w || f.y+f.height>h || f.data_offset+f.data_length>bytes.length) throw Error('code')
    }
  } else if (format==='png') [w,h] = pngSize(bytes)
  else if (format==='jpeg') [w,h] = jpegSize(bytes)
  else {
    if (raw.slice(12,16)!=='VP8 ' || raw.slice(23,26)!=='\x9d\x01\x2a') throw Error('code')
    const view = new DataView(bytes.buffer)
    w = view.getUint16(26,true)
    h = view.getUint16(28,true)
  }
  if (!w || !h || w>96 || h>96) throw Error('code')
  const src = 'data:image/'+format+';base64,'+base64(bytes)
  const decoded = await load(src)
  if (decoded.naturalWidth!==w || decoded.naturalHeight!==h) throw Error('code')
  let still = src
  if (frames>1) {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d')!.drawImage(decoded,0,0)
    still = canvas.toDataURL()
  }
  return {src,still,payload,format,width:w,height:h,frames,originalFrames:frames,bytes:bytes.length}
}

// Some canvas encoders add an sRGB profile larger than the thumbnail. Our
// opaque sRGB canvas can use a simple WebP container with the same VP8 chunk.
function compactWebp(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer)
  if (view.getUint32(12)===0x56503820) return bytes
  for (let i=12; i+8<=bytes.length;) {
    const size = view.getUint32(i+4,true)
    const end = i+8+size+(size&1)
    if (end>bytes.length) break
    if (view.getUint32(i)===0x56503820) {
      const out = new Uint8Array(12+end-i)
      out.set(bytes.subarray(0,12))
      new DataView(out.buffer).setUint32(4,out.length-8,true)
      out.set(bytes.subarray(i,end),12)
      return out
    }
    i = end
  }
}

function fitPhoto(photo: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d',{alpha:false,colorSpace:'srgb'})!
  const {naturalWidth:w,naturalHeight:h} = photo
  const sizes = [...new Set([96,80,64,48,40,30,24,16].map(n=>Math.min(n,Math.max(w,h))))]
  for (const side of sizes) {
    const scale = side / Math.max(w,h)
    canvas.width = Math.max(1,Math.round(w*scale))
    canvas.height = Math.max(1,Math.round(h*scale))
    ctx.fillStyle = '#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(photo,0,0,canvas.width,canvas.height)
    const png = canvas.toDataURL('image/png').split(',')[1]
    if (png.length <= limit*4/3) return from64(png)
    const quality = side > 48 ? [.86,.74,.61] : [.84,.69,.53,.35,.2]
    for (const format of ['webp','jpeg']) {
      for (const q of quality) {
        const output = canvas.toDataURL('image/'+format,q)
        if (!output.startsWith('data:image/'+format+';base64,')) break
        const raw = from64(output.split(',')[1])
        const bytes = format==='webp' ? compactWebp(raw) : raw
        if (bytes && bytes.length<=limit) return bytes
      }
    }
  }
  throw Error('fit')
}

async function samplesToPocket(samples:Samples,signal:AbortSignal,compact:boolean):Promise<Pocket> {
  if (compact && gifLimit<48) throw Error('fit')
  const moving=samples.delays.length>1
  const first=moving ? samples.data.slice(0,samples.width*samples.height*4) : undefined
  let gif:GifResult
  try {
    gif=await run<GifResult>({kind:'samples',...samples,compact,limit:compact?gifLimit:limit},signal)
  } catch (e) {
    if (!first || signal.aborted || (e as Error).message!=='motion') throw e
    return samplesToPocket({...samples,data:first,delays:[100]},signal,true)
  }
  const link=compact ? (moving?gifPrefix:stillPrefix)+digits(gif.bytes)
    : prefix+base64(gif.bytes).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
  const result=await unpack(link,signal)
  if (moving) result.originalFrames=gif.originalFrames
  return result
}

async function imageFile(file: File, read: boolean, signal: AbortSignal, compact: boolean): Promise<Pocket> {
  if (file.size>maxFile) throw Error('large')
  if (limit<64 && !read) throw Error('fit')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const header = String.fromCharCode(...bytes.subarray(0,32))
  const type = kind(header)
  if (type==='gif' && read) throw Error('code')
  let result: Uint8Array, count = 1
  if (type==='gif' && !read) {
    if (compact && gifLimit<48) throw Error('fit')
    const gif = await run<GifResult>({kind:'gif',data:bytes,limit:compact ? gifLimit : limit,compact},signal)
    if (compact) {
      const pocket = await unpack(gifPrefix+digits(gif.bytes),signal)
      pocket.originalFrames = gif.originalFrames
      return pocket
    }
    result = gif.bytes
    count = gif.originalFrames
  } else {
    if (type==='webp') {
      const view = new DataView(bytes.buffer)
      let w: number, h: number
      const chunk = header.slice(12,16)
      if (chunk==='VP8X') {
        if (bytes[20]&2) throw Error('animated')
        w = 1+(view.getUint32(24,true)&0xffffff)
        h = 1+(view.getUint32(26,true)>>>8)
      } else if (chunk==='VP8L') {
        const bits = view.getUint32(21,true)
        w = 1+(bits&0x3fff)
        h = 1+((bits>>>14)&0x3fff)
      } else if (chunk==='VP8 ') {
        w = view.getUint16(26,true)&0x3fff
        h = view.getUint16(28,true)&0x3fff
      } else throw Error('invalid')
      if (w*h>64_000_000) throw Error('large')
    }
    if (type==='jpeg' || type==='png') {
      const [w,h] = type==='jpeg' ? jpegSize(bytes) : pngSize(bytes)
      if (w*h>64_000_000) throw Error('large')
    }
    if (signal.aborted) throw Error('cancelled')
    const url = URL.createObjectURL(new Blob([bytes],{type:'image/'+type}))
    try {
      const image = await load(url)
      if (signal.aborted) throw Error('cancelled')
      if (read) {
        const canvas = document.createElement('canvas')
        const scale = Math.min(1,1600/Math.max(image.width,image.height))
        const width = canvas.width = Math.max(1,Math.round(image.width*scale))
        const height = canvas.height = Math.max(1,Math.round(image.height*scale))
        const ctx = canvas.getContext('2d',{alpha:false})!
        ctx.drawImage(image,0,0,width,height)
        const {data} = ctx.getImageData(0,0,width,height)
        const code = await run<string>({kind:'read',data,width,height},signal)
        try { return await unpack(code,signal) } catch { throw Error('code') }
      }
      if (compact) return samplesToPocket(imageSample(image),signal,true)
      result = fitPhoto(image)
    } finally { URL.revokeObjectURL(url) }
  }
  const encoded = base64(result).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
  const pocket = await unpack(prefix+encoded,signal)
  pocket.originalFrames = count
  return pocket
}

const images = new Set(['GIF','JPG','JPEG','JFIF','PNG','WEBP'])
const media = new Set(['MP4','M4V','MOV','WEBM','MKV','OGV','WAV','WAVE','OGG','OGA','OPUS','FLAC','M4A','MP3','AAC'])
export async function processFile(file: File, read: boolean, signal: AbortSignal, compact=true, infoOnly=false): Promise<Pocket> {
  if (read) return imageFile(file,true,signal,compact)
  const info=fileCard(file)
  const {label}=info
  const show=(card:Card)=>unpack(cardPrefix+packCard(card,gifLimit),signal)
  // In info-only mode do not even read a header or ask the browser to decode.
  if (infoOnly || !file.size) return show(info)
  if (/^(?:\.env(?:\.|$)|\.?credentials?\.|\.?secrets?\.|\.?passwords?\.|id_(?:rsa|ed25519)\b)/i.test(file.name)) return show(info)
  if (images.has(label) || (label==='FILE' && /^image\/(gif|jpeg|png|webp)$/.test(file.type))) {
    if (file.size>maxFile) return show(info)
    let pocket:Pocket
    try { pocket=await imageFile(file,false,signal,compact) }
    catch (err) {
      if (!signal.aborted && ['animated','large'].includes((err as Error).message)) return show(info)
      throw err
    }
    pocket.source=pocket.ready || pocket.format!=='gif' ? 'photo' : 'gif'
    return pocket
  }
  if (!isDocument(label) && label!=='PDF' && !media.has(label)) return show(info)
  try {
    let preview:Card|Samples
    if (isDocument(label)) preview=await documentCard(file,signal)
    else {
      const header=String.fromCharCode(...new Uint8Array(await file.slice(0,64).arrayBuffer()))
      signal.throwIfAborted()
      if (label==='PDF' && header.startsWith('%PDF-')) preview=await pdfPreview(file,signal)
      else {
        const mime=localMediaType(label,header)
        if (!mime) return show(info)
        preview=await sampleMedia(file,label,mime,signal)
      }
    }
    signal.throwIfAborted()
    if ('data' in preview) {
      const result=await samplesToPocket(preview,signal,label==='PDF' || compact)
      result.source=label==='PDF' ? 'scan' : 'video'
      return result
    }
    // A last check for common credential markers. It cannot detect all
    // private data. The sender must still review the entire excerpt.
    if ('pages' in preview && preview.pages.some(value=>
      /-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:password|passwd|secret|api[_ -]?key|access[_ -]?token|密碼|金鑰)\s*["']?\s*[:=：]|authorization\s*:\s*bearer\b/i.test(value)
    )) return show(info)
    return await show(preview)
  } catch (err) {
    if (signal.aborted) throw err
    if (label==='PDF' && (err as Error).message==='pdf-reader') {
      return {...await show(info),readerUnavailable:true}
    }
    return show(info)
  }
}
