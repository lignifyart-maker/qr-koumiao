import { create, type QRCodeSegment } from 'qrcode'

export type LocalLink = { payload: string; host: string }
export type Print = LocalLink & { canvas: HTMLCanvasElement; png: Promise<Blob>; svg: Blob; cells: number }
export type Problem = 'invalid' | 'long' | 'empty'
// Version 40, error correction M, one UTF-8 byte segment.
export const MAX_BYTES = 2331

/** Validate with URL but keep the supplied spelling, query order, escapes and fragment. */
export function parseLink(raw: string): LocalLink | Problem {
  const value = raw.trim()
  if (!value) return 'empty'
  if (value.length > MAX_BYTES) return 'long'
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return 'invalid'
  const explicit = /^https?:\/\//i.test(value)
  if (!explicit && !/^(?:[^\s/:?#@]+\.[^\s/:?#@]+|localhost|\[[\da-f:]+\])(?::\d+)?(?:[/?#]|$)/i.test(value)) {
    return 'invalid'
  }
  const payload = explicit ? value : 'https://' + value
  if (!/^https?:\/\/[^/\s]/i.test(payload)) return 'invalid'
  try {
    const { hostname, username, password, host } = new URL(payload)
    if (username || password || hostname.startsWith('.') || hostname.includes('..')) return 'invalid'
    if (new TextEncoder().encode(payload).length > MAX_BYTES) return 'long'
    return { payload, host }
  } catch {
    return 'invalid'
  }
}

/** All formats use the same matrix, with 4 unmarked modules on every side. */
export function makePrint(link: LocalLink, canvas: HTMLCanvasElement): Print {
  // Explicit numeric mode keeps the decimal GIF data compact. Never convert
  // the digits to a JS number or modify how ordinary URLs are spelled.
  const compact = /^(https?:\/\/[^#\s]+#[gfs]=)([0-9]{1,600})$/.exec(link.payload)
  const parts: QRCodeSegment[] = compact
    ? [{mode:'byte',data:new TextEncoder().encode(compact[1])},{mode:'numeric',data:compact[2]}]
    : [{mode:'byte',data:new TextEncoder().encode(link.payload)}]
  const { modules } = create(parts, { errorCorrectionLevel: 'M' })
  const cells = modules.size + 8
  const unit = Math.ceil(1024 / cells)
  const pixels = cells * unit
  canvas.width = canvas.height = pixels
  const ctx = canvas.getContext('2d', {alpha: false})!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, pixels, pixels)
  ctx.fillStyle = '#000'
  let runs = ''
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size;) {
      if (!modules.get(y, x)) { x++; continue }
      const start = x
      while (x < modules.size && modules.get(y, x)) x++
      const width = x - start
      ctx.fillRect((start + 4) * unit, (y + 4) * unit, width * unit, unit)
      runs += 'M' + (start+4) + ' ' + (y+4) + 'h' + width + 'v1h-' + width + 'z'
    }
  }
  const svg = new Blob([
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + pixels + '" height="' + pixels +
    '" viewBox="0 0 ' + cells + ' ' + cells + '" shape-rendering="crispEdges">' +
    '<rect width="100%" height="100%" fill="white"/><path fill="black" d="' + runs + '"/></svg>'
  ], { type: 'image/svg+xml' })
  // Capture now, before any later paste reuses the canvas. CSS never affects this bitmap.
  const png = new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG unavailable')), 'image/png'))
  void png.catch(() => {}) // Each export control handles an unavailable PNG independently.
  return { ...link, canvas, png, svg, cells }
}
