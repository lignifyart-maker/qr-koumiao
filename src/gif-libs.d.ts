declare module 'omggif' {
  export class GifReader {
    constructor(bytes: Uint8Array)
    width: number
    height: number
    numFrames(): number
    loopCount(): number | null
    frameInfo(i: number): {
      x: number; y: number; width: number; height: number; delay: number; disposal: number
      data_offset: number; data_length: number; palette_offset: number | null
    }
    decodeAndBlitFrameRGBA(i: number, pixels: Uint8Array): void
  }
  export class GifWriter {
    constructor(bytes: Uint8Array, w: number, h: number, options: {palette: number[]; loop?: number})
    addFrame(x: number, y: number, w: number, h: number, indexed: Uint8Array,
             options: {delay: number; disposal: number}): number
    end(): number
  }
}
declare module 'gifenc' {
  export function quantize(rgba: Uint8Array, count: number, options: {format: 'rgb444' | 'rgb565'}): number[][]
  export function applyPalette(rgba: Uint8Array, palette: number[][], format: 'rgb444' | 'rgb565'): Uint8Array
  export function GIFEncoder(): {
    writeFrame(pixels: Uint8Array, width: number, height: number, options: {
      palette?: number[][]; delay: number; repeat: number; dispose: number
    }): void
    finish(): void
    bytes(): Uint8Array<ArrayBuffer>
  }
}
