import jsQR from 'jsqr'
import { enlargeGif, fitGif, fitSamples, renderGif } from './gif'

export type MediaJob =
  | { kind:'gif'; data:Uint8Array; limit:number; compact:boolean }
  | { kind:'enlarge'; data:Uint8Array }
  | { kind:'samples'; data:Uint8Array; width:number; height:number; delays:number[]; limit:number; compact:boolean }
  | { kind:'render'; data:Uint8Array; width:number; height:number; delays:number[] }
  | { kind:'read'; data:Uint8ClampedArray; width:number; height:number }

function readCode({data,width,height}: Extract<MediaJob,{kind:'read'}>) {
  const options = {inversionAttempts:'dontInvert'} as const
  const direct = jsQR(data,width,height,options)
  if (direct) return direct.data
  // Screenshots sometimes round alternate rows of a dense QR by one pixel.
  // Retry at two different scales without blurring the cell boundaries.
  for (const scale of [1.5,2/3]) {
    const w = Math.round(width*scale), h = Math.round(height*scale)
    if (Math.min(w,h)<180 || Math.max(w,h)>1800) continue
    const out = new Uint8ClampedArray(w*h*4)
    const dest = new Uint32Array(out.buffer)
    const src = new Uint32Array(data.buffer)
    for (let y=0; y<h; y++) {
      const row = Math.floor((y+.5)*height/h)*width
      for (let x=0; x<w; x++) dest[y*w+x] = src[row+Math.floor((x+.5)*width/w)]
    }
    const retry = jsQR(out,w,h,options)
    if (retry) return retry.data
  }
  return ''
}

// Each job owns its worker so a new drop can cancel a long decode immediately.
self.onmessage = ({data:job}: MessageEvent<MediaJob>) => {
  try {
    if (job.kind === 'gif') {
      self.postMessage({result:fitGif(job.data,job.limit,job.compact)})
    } else if (job.kind === 'samples') {
      self.postMessage({result:fitSamples(job.data,job.width,job.height,job.delays,job.limit,job.compact)})
    } else if (job.kind === 'enlarge' || job.kind === 'render') {
      const result = job.kind==='render' ? renderGif(job.data,job.width,job.height,job.delays) : enlargeGif(job.data)
      self.postMessage({result},{transfer:[result.bytes.buffer]})
    } else {
      self.postMessage({result:readCode(job)})
    }
  } catch (e) {
    self.postMessage({error:e instanceof Error ? e.message : 'invalid'})
  }
}
