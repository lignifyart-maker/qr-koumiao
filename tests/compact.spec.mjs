import { test, expect } from '@playwright/test'
import { GifReader } from 'omggif'
import { digits, packFrames, restoreGif } from '../src/compact.ts'
import QR from 'qrcode'

test('a saved numeric fragment preserves exact colours, a merged delay and a long delay',()=>{
  // This example is deliberately frozen. Changing the encoder must never
  // make an already shared compact image unreadable.
  const threeByTwoGif='96906431068422939548654020242868737592418634995643714'
  const reader=new GifReader(restoreGif(threeByTwoGif))
  expect([reader.width,reader.height,reader.numFrames()]).toEqual([3,2,2])
  const out=Buffer.alloc(24)
  for(const [i,colors,delay] of [[0,[0,1,0,1,0,0],23],[1,[2,1,0,0,0,1],350]]) {
    reader.decodeAndBlitFrameRGBA(i,out)
    expect(colors.map((_,j)=>out.readUIntBE(j*4,3))).toEqual(colors.map(c=>[0x214299,0x70ff76,0xee1512][c]))
    expect(reader.frameInfo(i).delay).toBe(delay)
  }
  expect(()=>restoreGif('0'+threeByTwoGif)).toThrow()
  expect(()=>restoreGif('8'.repeat(601))).toThrow()
})

test('tiny palettes round-trip for different aspect ratios, repeated poses and single-pixel changes',()=>{
  let seed=1601
  const random=max=>{ seed=(seed*48271)%2147483647; return seed%max }
  for(let n=1;n<=16;n++){
    const w=n%5+1, h=6, count=1+n%8
    const palette=Array.from({length:n},(_,i)=>0x100001*(i%16)+0x1000)
    const frames=Array.from({length:count},(_,i)=>({
      delay:i===0 ? 255 : 12,
      pixels:Uint8Array.from({length:w*h},()=>random(n))
    }))
    if(n===1)frames.length=1
    if(n===3)frames[1].pixels.set(frames[0].pixels)
    const result=packFrames(frames,palette,w,h,240,frames.length>1)
    const reader=new GifReader(restoreGif(digits(result.bytes)))
    const actual=Buffer.alloc(w*h*4)
    let p=0
    for(let i=0;i<reader.numFrames();i++){
      reader.decodeAndBlitFrameRGBA(i,actual)
      let delay=reader.frameInfo(i).delay
      while(delay>0) {
        const frame=frames[p++]
        expect(Array.from(frame.pixels,(_,j)=>actual.readUIntBE(j*4,3))).toEqual(Array.from(frame.pixels,c=>palette[c]))
        delay-=frame.delay
      }
      expect(delay).toBe(0)
    }
    expect(p).toBe(frames.length)
  }
})

test('the numeric segment at the production byte limit fits a 57-module level M code',()=>{
  const data=digits(new Uint8Array(155).fill(255))
  const qr=QR.create([{mode:'byte',data:'https://lignifyart-maker.github.io/qr-koumiao/v.html#g='},
    {mode:'numeric',data}],{errorCorrectionLevel:'M'})
  expect(qr.modules.size).toBe(57)
})
