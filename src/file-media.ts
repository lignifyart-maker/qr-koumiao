import { GifReader } from 'omggif'
import type { Card } from './file-card'

export type Samples = {data:Uint8Array; width:number; height:number; delays:number[]}

export function canvasSize(w:number,h:number,side:number,upscale=false) {
  if (!Number.isFinite(w*h) || !w || !h || w<0 || h<0 || w*h>64000000) throw Error('large')
  const scale=Math.min(upscale ? Infinity : 1,side/Math.max(w,h))
  const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale))
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})!
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,width,height)
  return {width,height,ctx}
}

export function imageSample(image:HTMLImageElement): Samples {
  const {width,height,ctx}=canvasSize(image.naturalWidth,image.naturalHeight,96)
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(image,0,0,width,height)
  const data=new Uint8Array(ctx.getImageData(0,0,width,height).data.buffer)
  return {data,width,height,delays:[100]}
}

// Keep the whole photograph visible. An understated pass of light animates
// the still between holds without cropping or adding a frame around it.
export function animatePhoto(tiny:Uint8Array): Samples {
  const reader=new GifReader(tiny)
  const w=reader.width,h=reader.height
  if (reader.numFrames()!==1 || w>96 || h>96) throw Error('code')
  const pixels=new Uint8Array(w*h*4)
  reader.decodeAndBlitFrameRGBA(0,pixels)
  const small=document.createElement('canvas')
  small.width=w;small.height=h
  small.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),w,h),0,0)
  const {width,height,ctx}=canvasSize(w,h,340,true)
  const delays=[245,16,16,16,16,16]
  const data=new Uint8Array(width*height*4*delays.length)
  for (let i=0;i<delays.length;i++) {
    ctx.drawImage(small,0,0,width,height)
    if (i) {
      const x=width*(i-1)/4
      const gradient=ctx.createLinearGradient(x-.43*width,0,x+.28*width,.23*width)
      gradient.addColorStop(0,'rgba(255,245,207,0)')
      gradient.addColorStop(.5,'rgba(255,245,207,.21)')
      gradient.addColorStop(1,'rgba(255,245,207,0)')
      ctx.fillStyle=gradient
      ctx.fillRect(0,0,width,height)
    }
    data.set(ctx.getImageData(0,0,width,height).data,i*width*height*4)
  }
  return {data,width,height,delays}
}

function waitFor(el:HTMLMediaElement, event:string, signal:AbortSignal) {
  return new Promise<void>((resolve,reject)=>{
    function finish() {
      clearTimeout(timer)
      el.removeEventListener(event,done)
      el.removeEventListener('error',fail)
      signal.removeEventListener('abort',fail)
    }
    function done() { finish();resolve() }
    function fail() { finish();reject(Error('invalid')) }
    const timer=window.setTimeout(fail,3500)
    el.addEventListener(event,done,{once:true})
    el.addEventListener('error',fail,{once:true})
    signal.addEventListener('abort',fail,{once:true})
    if (signal.aborted) fail()
  })
}

// Only pass recognized local containers to the browser. Playlists, external
// URLs and HTML never reach a media element. No sound is played.
export function localMediaType(label:string,header:string) {
  const riff=header.startsWith('RIFF')
  const mp4=header.slice(4,8)==='ftyp'
  if (mp4 && ['MP4','M4V','MOV'].includes(label)) return label==='MOV' ? 'video/quicktime' : 'video/mp4'
  if (header.startsWith('\x1a\x45\xdf\xa3') && ['WEBM','MKV'].includes(label)) return 'video/webm'
  if (header.startsWith('OggS') && label==='OGV') return 'video/ogg'
  if (riff && header.slice(8,12)==='WAVE' && ['WAV','WAVE'].includes(label)) return 'audio/wav'
  if (header.startsWith('OggS') && ['OGG','OGA','OPUS'].includes(label)) return 'audio/ogg'
  if (header.startsWith('fLaC') && label==='FLAC') return 'audio/flac'
  if (mp4 && label==='M4A') return 'audio/mp4'
  if ((header.startsWith('ID3') || (header.charCodeAt(0)===255 && (header.charCodeAt(1)&224)===224)) &&
      ['MP3','AAC'].includes(label)) return label==='MP3' ? 'audio/mpeg' : 'audio/aac'
  return ''
}

function waveform(label:string,seconds:number,length:number,sample:(i:number)=>number):Card {
  if (!length || !Number.isFinite(seconds) || seconds<=0 || seconds>120) throw Error('large')
  const bins=48
  const wave=Array.from({length:bins},(_,i)=>{
    let peak=0
    const end=Math.floor((i+1)*length/bins)
    for (let j=Math.floor(i*length/bins);j<end;j++) peak=Math.max(peak,Math.abs(sample(j)))
    return peak
  })
  const max=Math.max(.001,...wave)
  return {kind:'wave',label,seconds:Math.max(1,Math.round(seconds)),peaks:wave.map(x=>Math.round(255*x/max))}
}

// PCM WAV does not need a media player, codec, playback permission or audio
// device. Visit the first channel in place, without allocating decoded audio.
function pcmWave(data:ArrayBuffer,label:string) {
  const v=new DataView(data)
  let rate=0, step=0, bits=0
  for (let i=12,n=0;i+8<=v.byteLength && n<512;n++) {
    const tag=v.getUint32(i),size=v.getUint32(i+4,true),offset=i+8
    if (offset+size>v.byteLength) break
    if (tag===0x666d7420 && size>=16) {
      if (v.getUint16(offset,true)!==1) return
      const channels=v.getUint16(offset+2,true)
      rate=v.getUint32(offset+4,true)
      step=v.getUint16(offset+12,true)
      bits=v.getUint16(offset+14,true)
      if (channels<1 || channels>8 || rate<1 || rate>384000 || ![8,16,24,32].includes(bits) ||
          step!==channels*bits/8) throw Error('invalid')
    }
    if (tag===0x64617461 && step && size>=step) {
      const count=Math.floor(size/step)
      return waveform(label,count/rate,count,index=>{
        const pos=offset+step*index
        if (bits===8) return (v.getUint8(pos)-128)/128
        return v.getInt16(pos+bits/8-2,true)/32768
      })
    }
    i=offset+size+(size&1)
  }
}

export async function sampleMedia(file:File, label:string, mime:string, signal:AbortSignal): Promise<Card|Samples> {
  const video=mime.startsWith('video/')
  if (file.size>(video?128:6)*1024*1024) throw Error('large')
  if (mime==='audio/wav') {
    const bytes=await file.arrayBuffer()
    signal.throwIfAborted()
    const wave=pcmWave(bytes,label)
    if (wave) return wave
  }
  const el=document.createElement(video ? 'video' : 'audio')
  el.preload='auto'
  el.muted=true
  if (el instanceof HTMLVideoElement) el.playsInline=true
  el.disableRemotePlayback=true
  const url=URL.createObjectURL(file.slice(0,file.size,mime))
  try {
    const ready=waitFor(el,'loadedmetadata',signal)
    el.src=url
    await ready
    const seconds=el.duration
    if (!Number.isFinite(seconds) || seconds<=0) throw Error('invalid')
    if (!(el instanceof HTMLVideoElement)) {
      if (seconds>120) throw Error('large')
      const audio=await new OfflineAudioContext(1,1,12000).decodeAudioData(await file.arrayBuffer())
      signal.throwIfAborted()
      const mono=audio.getChannelData(0)
      return waveform(label,audio.duration,mono.length,i=>mono[i])
    }
    if (el.videoWidth*el.videoHeight>17000000) throw Error('large')
    const {width,height,ctx}=canvasSize(el.videoWidth,el.videoHeight,96)
    const count=Math.max(2,Math.min(8,Math.ceil(seconds*5)))
    const delays=Array.from({length:count},()=>Math.max(10,Math.round(100*Math.min(seconds,2.4)/count)))
    const data=new Uint8Array(width*height*4*count)
    const deadline=performance.now()+8500
    for (let i=0;i<count;i++) {
      signal.throwIfAborted()
      if (performance.now()>deadline) throw Error('large')
      const ready=waitFor(el,'seeked',signal)
      el.currentTime=seconds*(i+.35)/count
      await ready
      ctx.drawImage(el,0,0,width,height)
      data.set(ctx.getImageData(0,0,width,height).data,i*width*height*4)
    }
    return {data,width,height,delays}
  } finally {
    el.removeAttribute('src')
    el.load()
    URL.revokeObjectURL(url)
  }
}
