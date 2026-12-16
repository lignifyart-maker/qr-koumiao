import { GifReader, GifWriter } from 'omggif'
import { applyPalette, quantize } from 'gifenc'
import { packFrames } from './compact'

type Frame = { pixels: Uint8Array; delay: number }
export type GifResult = { bytes: Uint8Array; originalFrames: number }
const side = 96
const frameLimit = 16
const dimensions = (width: number, height: number, edge: number) => {
  const scale = Math.min(1, edge / Math.max(width, height))
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))]
}

// Box averaging, including partially covered edge pixels. Flatten transparency
// on white only after the source GIF has been composited.
function shrink(src: Uint8Array, width: number, height: number, w: number, h: number) {
  const pixels = new Uint8Array(w * h * 4)
  const dx = width / w, dy = height / h, area = dx * dy
  for (let y = 0, p = 0; y < h; y++) {
    const top = y * dy, bottom = Math.min(height, (y + 1) * dy)
    for (let x = 0; x < w; x++) {
      const left = x * dx, right = Math.min(width, (x + 1) * dx)
      let r = 0, g = 0, b = 0
      for (let sy = Math.floor(top); sy < bottom; sy++) {
        const weight = Math.min(bottom, sy + 1) - Math.max(top, sy)
        for (let sx = Math.floor(left); sx < right; sx++) {
          const a = weight * (Math.min(right, sx + 1) - Math.max(left, sx))
          const offset = (sy * width + sx) * 4
          if (!src[offset + 3]) { r += 255 * a; g += 255 * a; b += 255 * a }
          else { r += src[offset] * a; g += src[offset + 1] * a; b += src[offset + 2] * a }
        }
      }
      pixels[p++] = Math.round(r / area)
      pixels[p++] = Math.round(g / area)
      pixels[p++] = Math.round(b / area)
      pixels[p++] = 255
    }
  }
  return pixels
}

function distance(a: Uint8Array, b: Uint8Array) {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i])
  return sum
}

// A little local contrast keeps eyes and outlines visible when a very small
// thumbnail is interpolated back up to the width of the recipient's screen.
function sharpen(rgb: Uint8Array, w: number, h: number) {
  const original = rgb.slice()
  const row = 4*w
  for (let y=1; y<h-1; y++) {
    for (let x=1; x<w-1; x++) {
      for (let c=0; c<3; c++) {
        const i = (y*w+x)*4+c
        const mean = (original[i-4]+original[i+4]+original[i-row]+original[i+row])/4
        rgb[i] = Math.min(255,Math.max(0,Math.round(original[i]+.52*(original[i]-mean))))
      }
    }
  }
}

// Keep the last displayed colour through minor quantization flicker. Compare
// against the last significant change so that a slow fade can still progress.
function stabilize(frames: Frame[], reduced: Map<Uint8Array,Uint8Array>, indexed: Map<Uint8Array,Uint8Array>) {
  const reference = reduced.get(frames[0].pixels)!.slice()
  let last = indexed.get(frames[0].pixels)!
  const filtered = new Map<Uint8Array,Uint8Array>()
  let moved = false
  for (let j=1; j<frames.length; j++) {
    const key = frames[j].pixels, rgb = reduced.get(key)!
    const idx = indexed.get(key)!.slice()
    for (let i=0,r=0; i<idx.length; i++,r+=4) {
      const change = Math.abs(reference[r]-rgb[r])+Math.abs(reference[r+1]-rgb[r+1])+Math.abs(reference[r+2]-rgb[r+2])
      if (change<120) idx[i]=last[i]
      else {
        reference[r]=rgb[r]
        reference[r+1]=rgb[r+1]
        reference[r+2]=rgb[r+2]
        if (idx[i]!==last[i]) moved=true
      }
    }
    filtered.set(key,idx)
    last=idx
  }
  if (moved) for (const [key,pixels] of filtered) indexed.set(key,pixels)
}

// Keep the first pose. Merge the least visible changes first, preserving time
// in centiseconds. This keeps a short blink in an otherwise still animation.
function reduce(frames: Frame[], count: number) {
  const list = frames.map(f => ({...f}))
  const costs = list.map(({pixels}, i) => i ? distance(pixels, list[i-1].pixels) : Infinity)
  while (list.length > count) {
    let at = 1
    for (let i = 2; i < list.length; i++) {
      if (costs[i] * Math.sqrt(list[i].delay) < costs[at] * Math.sqrt(list[at].delay)) at = i
    }
    list[at-1].delay += list[at].delay
    list.splice(at, 1)
    costs.splice(at, 1)
    if (at < list.length) costs[at] = distance(list[at-1].pixels, list[at].pixels)
  }
  return list
}

function compose(reader: GifReader, data: Uint8Array) {
  const {width, height} = reader
  const n = reader.numFrames()
  if (!n || !width || !height) throw Error('invalid')
  if (width * height > 8_000_000 || n > 1200) throw Error('large')
  let work = 0
  for (let i = 0; i < n; i++) {
    const f = reader.frameInfo(i)
    const size = data[f.data_offset]
    if (!f.width || !f.height || f.x + f.width > width || f.y + f.height > height ||
        f.palette_offset == null || size < 2 || size > 8 || f.data_length < 4 ||
        f.data_offset + f.data_length > data.length) throw Error('invalid')
    work += f.disposal === 3 ? width * height : f.width * f.height
    if (work > 250_000_000) throw Error('large')
  }
  const [w,h] = dimensions(width, height, side)
  let screen = new Uint8Array(width * height * 4)
  const frames: Frame[] = []
  // Bound resampling and frame storage even for long, heavily optimized GIFs.
  const samples = Math.min(n, Math.max(8, Math.min(96, Math.floor(48_000_000 / (width * height)))))
  const selected = new Set(Array.from({length:samples}, (_, i) => Math.round(i * (n-1) / Math.max(1,samples-1))))
  for (let i = 0; i < n; i++) {
    const f = reader.frameInfo(i)
    const before = f.disposal === 3 ? screen.slice() : undefined
    reader.decodeAndBlitFrameRGBA(i, screen)
    const delay = f.delay < 2 ? 10 : f.delay
    if (selected.has(i)) frames.push({pixels:shrink(screen,width,height,w,h),delay})
    else frames[frames.length-1].delay += delay
    if (before) screen = before
    if (f.disposal === 2) {
      for (let y = f.y; y < f.y + f.height; y++) {
        const start = (y * width + f.x) * 4
        screen.fill(0,start,start + f.width*4)
      }
    }
  }
  return {w,h,frames:reduce(frames,frameLimit)}
}

// Use a common palette and store just the rectangle that changed. Identical
// adjacent poses share a delay. No metadata or source extensions are copied.
function encode(frames: Frame[], palette: number[], w: number, h: number, max: number, animated: boolean) {
  const data = new Uint8Array(max)
  const writer = new GifWriter(data,w,h, animated ? {palette,loop:0} : {palette})
  let previous: Uint8Array | undefined, count = 0
  for (let i = 0; i < frames.length; i++) {
    const {pixels} = frames[i]
    let delay = frames[i].delay
    while (i+1 < frames.length && !distance(pixels,frames[i+1].pixels)) delay += frames[++i].delay
    let x = 0, y = 0, width = w, height = h, patch = pixels
    if (previous) {
      let right = 0, bottom = 0
      x = w
      y = h
      for (let p=0; p<pixels.length; p++) {
        if (pixels[p] === previous[p]) continue
        const px = p % w, py = Math.floor(p / w)
        x = Math.min(x,px)
        y = Math.min(y,py)
        right = Math.max(right,px)
        bottom = Math.max(bottom,py)
      }
      width = right-x+1
      height = bottom-y+1
      patch = new Uint8Array(width*height)
      for (let row=0; row<height; row++) {
        const start = (row+y)*w+x
        patch.set(pixels.subarray(start,start+width),row*width)
      }
    }
    const used = writer.addFrame(x,y,width,height,patch,{delay:Math.min(delay,65535),disposal:1})
    if (used >= max) return
    previous = pixels
    count++
  }
  if (animated && count < 2) return
  return {bytes:data.slice(0,writer.end()),count}
}

export function fitGif(data: Uint8Array, max: number, compact = false): GifResult {
  const reader = new GifReader(data)
  const {w,h,frames} = compose(reader,data)
  const originalFrames = reader.numFrames()
  const animated = originalFrames > 1
  const counts = [...new Set([frames.length,12,10,8,6,5,4,3,2].filter(n => n <= frames.length))]
  const levels = counts.map(n => reduce(frames,n))
  const edges = compact ? [48,40,34,30,26,24,22,20,19,18,17,16,15,14,13,12,11,10,9,8,7,6]
                        : [96,80,64,56,48,42,36,32,30,28,26,24,22,20,18,16,14,12,10,8]
  const sizes = [...new Set(edges.map(n => Math.min(n,Math.max(w,h))))]
  const sample = new Uint8Array(frames.length*w*h*4)
  frames.forEach((frame,i) => sample.set(frame.pixels,i*w*h*4))
  const palettes = (compact ? [12,8,6,4,3] : [64,32,16,8,4]).map(k => quantize(sample,k,{format:'rgb444'}))
  const unique = palettes.filter((p,i) => !i || p.length < palettes[i-1].length)
  let best: Uint8Array | undefined, score = 0
  const motion = (n: number) => compact ? Math.min(n,4) ** .82 * Math.max(1,n/4) ** .24
                                       : Math.min(n,6) ** 1.15 * Math.max(1,n/6) ** .55
  const encodeFrames = compact ? packFrames : encode
  // Compare actual encodings. Balance spatial detail with motion and color.
  for (const edge of sizes) {
    const [width,height] = dimensions(reader.width,reader.height,edge)
    const reduced = new Map(frames.map(({pixels}) => [pixels,shrink(pixels,w,h,width,height)]))
    const tiny = compact && width<w && height<h
    if (tiny) for (const pixels of reduced.values()) sharpen(pixels,width,height)
    for (const colors of unique) {
      const bits = Math.max(1,Math.log2(colors.length))
      const base = compact ? edge * Math.min(3,bits) ** .92 * Math.max(1,bits/3) ** .32
                           : edge * Math.min(4,bits) ** .82 * Math.max(1,bits/4) ** .22
      if (base * motion(frames.length) <= score) continue
      const palette = colors.map(([r,g,b]) => (r<<16) | (g<<8) | b)
      while (palette.length < 2 || (palette.length & (palette.length-1))) palette.push(0)
      const indexed = new Map(frames.map(({pixels}) => [pixels,applyPalette(reduced.get(pixels)!,colors,'rgb444')]))
      if (tiny && animated) stabilize(frames,reduced,indexed)
      for (const level of levels) {
        if (base * motion(level.length) <= score) break
        const result = encodeFrames(level.map(f => ({pixels:indexed.get(f.pixels)!,delay:f.delay})),
                              palette,width,height,max,animated)
        if (!result) continue
        const quality = base * motion(result.count)
        if (quality > score) { best = result.bytes; score = quality }
        if (result.count === level.length) break
      }
    }
  }
  if (!best) throw Error('motion')
  return {bytes:best,originalFrames}
}
