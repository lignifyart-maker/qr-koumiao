import { GifWriter } from 'omggif'

export type Frame = { pixels: Uint8Array; delay: number }

// #g= v1 carries a palette, frame delays and the pixels of this particular
// animation. The leading 1 preserves zeros during lossless decimal conversion.
// QR numeric mode represents three decimal digits in ten bits.
export function digits(bytes: Uint8Array) {
  return BigInt('0x1'+Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('')).toString()
}
export function unpackDigits(text: string) {
  if (!/^[1-9][0-9]{1,599}$/.test(text)) throw Error('code')
  const hex = BigInt(text).toString(16)
  if (hex[0]!=='1' || !(hex.length&1)) throw Error('code')
  const data = new Uint8Array((hex.length-1)/2)
  for (let i=0; i<data.length; i++) data[i] = parseInt(hex.slice(i*2+1,i*2+3),16)
  return data
}
export function checksum(bytes: Uint8Array) {
  let a=0, b=0
  for (const byte of bytes) { a = (a+byte)%255; b = (b+a)%255 }
  return (a<<8) | b
}

// In each frame the change mask depends on whether the pixels above
// and to the left changed. A changed pixel is likely to match a neighbour
// or the original pose. These predictors only use previously decoded data.
function pixelStream(w: number, h: number, colors: number, pixels: Uint8Array, budget: number, input?: Uint8Array) {
  const area = w*h
  const output: number[] = []
  let low=0, high=65535, value=0, pending=0, offset=0, buffer=0, bits=0
  function read() {
    // The encoder terminates with a partial interval. Only the 16-bit
    // decoder lookahead can extend past the end of the last byte.
    if (offset>=input!.length*8+16) throw Error('code')
    const bit = offset++
    return (input![bit>>3] >> (7-(bit&7))) & 1
  }
  if (input) for (let b=0; b<16; b++) value = value*2+read()
  function write(bit: number) {
    buffer = (buffer<<1)|bit
    if (++bits===8) { output.push(buffer); bits=0; buffer=0 }
  }
  function emit(bit: number) {
    write(bit)
    while (pending>0) { write(1-bit); pending-- }
  }

  // 16-bit arithmetic coding. Both directions narrow the same interval
  // and renormalize on each resolved bit or pending middle-half bit.
  function symbol(start: number, end: number, total: number) {
    const range = high-low+1
    high = low+Math.floor(range*end/total)-1
    low += Math.floor(range*start/total)
    for (;;) {
      let shift = 0
      if (high<32768) { if (!input) emit(0) }
      else if (low>=32768) { if (!input) emit(1); shift=32768 }
      else if (low>=16384 && high<49152) { pending++; shift=16384 }
      else break
      low = (low-shift)*2
      high = (high-shift)*2+1
      if (input) value = (value-shift)*2+read()
    }
  }
  const point = (total: number) => Math.floor(((value-low+1)*total-1)/(high-low+1))
  const flag = [8,1,2,1,1,2]
  const weights = new Uint16Array(colors)
  const base = new Uint16Array(colors).fill(1)
  const changes = new Uint8Array(area)
  let mass = colors
  for (let i=0; i<pixels.length; i++) {
    if (!input && output.length>budget) return
    const at = i%area, x = at%w
    const last = i>=area ? pixels[i-area] : -1
    if (last>=0) {
      const ctx = 2*((x ? changes[at-1] : 0)+(at>=w ? changes[at-w] : 0))
      const same = flag[ctx], total = same+flag[ctx+1]
      const changed = input ? point(total)>=same : pixels[i]!==last
      symbol(changed ? same : 0,changed ? total : same,total)
      changes[at] = changed ? 1 : 0
      flag[ctx+changes[at]]++
      if (total>=1024) {
        flag[ctx] = (flag[ctx]+1)>>1
        flag[ctx+1] = (flag[ctx+1]+1)>>1
      }
      if (!changed) { pixels[i]=last; continue }
    }

    weights.set(base)
    let total = mass
    if (x) { weights[pixels[i-1]]+=mass; total+=mass }
    if (at>=w) { weights[pixels[i-w]]+=mass; total+=mass }
    if (i>=area*2) { weights[pixels[at]]+=2*mass; total+=2*mass }
    if (last>=0) { total-=weights[last]; weights[last]=0 }
    if (!total) throw Error('code')
    const cursor = input ? point(total) : -1
    let color = 0, start = 0
    while (color<colors && (input ? cursor>=start+weights[color] : color<pixels[i])) start+=weights[color++]
    if (color>=colors || !weights[color]) throw Error('code')
    symbol(start,start+weights[color],total)
    pixels[i] = color
    base[color]++
    // Keep the maximum model weight below the minimum coding interval.
    if (++mass>=1024) {
      mass=0
      for (let c=0; c<colors; c++) { base[c]=(base[c]+1)>>1; mass+=base[c] }
    }
  }
  if (input) return pixels
  pending++
  emit(low<16384 ? 0 : 1)
  if (bits) output.push(buffer<<(8-bits))
  if (output.length<=budget) return Uint8Array.from(output)
}

// Layout: dimensions, frame/palette counts, RGB entries, centisecond delays,
// the pixel stream, then a checksum to reject incomplete links.
export function packFrames(frames: Frame[], palette: number[], w: number, h: number, limit: number, animated: boolean) {
  const delays: number[] = []
  const poses: Uint8Array[] = []
  for (const {pixels,delay} of frames) {
    const last = poses[poses.length-1]
    if (last && pixels.every((value,i)=>value===last[i])) delays[delays.length-1] += delay
    else { poses.push(pixels); delays.push(delay) }
  }
  if (animated && poses.length<2) return
  const count = poses.length
  if (!w || !h || w>96 || h>96 || !count || count>16) throw Error('invalid')
  const size = w*h
  const indices = new Uint8Array(size*count)
  const map = new Map<number,number>()
  let i = 0
  for (const pose of poses) {
    if (pose.length!==size) throw Error('invalid')
    for (const px of pose) {
      if (!map.has(px)) map.set(px,map.size)
      indices[i++] = map.get(px)!
    }
  }
  if (map.size>16) return
  const header = [w,h,((count-1)<<4)|(map.size-1)]
  for (const index of map.keys()) {
    const rgb = palette[index]
    header.push(rgb>>16,(rgb>>8)&255,rgb&255)
  }
  for (const ticks of delays) {
    const d = Math.min(65535,ticks)
    if (d<255) header.push(d)
    else header.push(255,d&255,d>>8)
  }
  const budget = limit-header.length-2
  if (budget<1) return
  const data = pixelStream(w,h,map.size,indices,budget)
  if (!data) return
  const bytes = new Uint8Array(header.length+data.length+2)
  bytes.set(header)
  bytes.set(data,header.length)
  const sum = checksum(bytes.subarray(0,-2))
  bytes[bytes.length-2] = sum>>8
  bytes[bytes.length-1] = sum&255
  return {bytes,count}
}

export function restoreGif(text: string) {
  const data = unpackDigits(text)
  const end = data.length-2
  if (end<8 || checksum(data.subarray(0,end))!==((data[end]<<8)|data[end+1])) throw Error('code')
  const w = data[0], h = data[1]
  const count = (data[2]>>4)+1, colors = (data[2]&15)+1
  if (!w || !h || w>96 || h>96) throw Error('code')
  let pos = 3
  const get = () => {
    if (pos>=end) throw Error('code')
    return data[pos++]
  }
  const palette = Array.from({length:colors},()=> (get()<<16)|(get()<<8)|get())
  while (palette.length<2 || (palette.length&(palette.length-1))) palette.push(0)
  const delays = Array.from({length:count},()=>{
    const n = get()
    return n===255 ? get()|(get()<<8) : n
  })
  if (pos>=end || delays.some(d=>d<2)) throw Error('code')
  const size = w*h
  const length = count*size
  const pixels = pixelStream(w,h,colors,new Uint8Array(length),0,data.subarray(pos,end))!
  const bytes = new Uint8Array(1024+2*length)
  const writer = new GifWriter(bytes,w,h,count>1?{palette,loop:0}:{palette})
  for (let i=0; i<count; i++) {
    writer.addFrame(0,0,w,h,pixels.subarray(i*size,(i+1)*size),{delay:delays[i],disposal:1})
  }
  const used = writer.end()
  if (used>bytes.length) throw Error('code')
  return bytes.slice(0,used)
}
