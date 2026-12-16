import assert from 'node:assert/strict'
import { GifReader } from 'omggif'

// Verify the actual download with an independent reader. Compare the whole
// image, including its edges, to a smooth enlargement of each thumbnail pose.
export function checkGifDownload(download,thumbnail) {
  assert.equal(download.subarray(0,6).toString(),'GIF89a')
  assert.equal(download.at(-1),0x3b)
  const original=new GifReader(thumbnail), saved=new GifReader(download)
  const {width:w,height:h}=original
  const {width,height}=saved
  const scale=340/Math.max(w,h)
  assert.equal(width,Math.max(1,Math.round(w*scale)))
  assert.equal(height,Math.max(1,Math.round(h*scale)))
  assert.equal(saved.numFrames(),original.numFrames())
  assert.equal(saved.loopCount(),original.loopCount())
  const src=Buffer.alloc(w*h*4)
  const dst=Buffer.alloc(width*height*4)
  let maxMeanError=0
  for(let i=0;i<saved.numFrames();i++){
    assert.equal(saved.frameInfo(i).delay,original.frameInfo(i).delay)
    original.decodeAndBlitFrameRGBA(i,src)
    saved.decodeAndBlitFrameRGBA(i,dst)
    let total=0,count=0
    // Cover all four corners and the interior, including gradient colours
    // between pixel centres. GIF palette quantization may move a colour.
    for(let sy=0;sy<=48;sy++){
      const y=Math.round(sy*(height-1)/48)
      const fy=Math.max(0,Math.min(h-1,(y+.5)*h/height-.5))
      const top=Math.floor(fy),bottom=Math.ceil(fy),v=fy-top
      for(let sx=0;sx<=48;sx++){
        const x=Math.round(sx*(width-1)/48)
        const fx=Math.max(0,Math.min(w-1,(x+.5)*w/width-.5))
        const left=Math.floor(fx),right=Math.ceil(fx),u=fx-left
        const offset=(y*width+x)*4
        assert.equal(dst[offset+3],255)
        for(let c=0;c<3;c++){
          const at=(x,y)=>src[(y*w+x)*4+c]
          const expected=at(left,top)*(1-u)*(1-v)+at(right,top)*u*(1-v)
                       + at(left,bottom)*(1-u)*v + at(right,bottom)*u*v
          total+=Math.abs(dst[offset+c]-expected)
          count++
        }
      }
    }
    maxMeanError=Math.max(maxMeanError,total/count)
    assert(total/count<8,'Downloaded frame differs from the image-only thumbnail')
  }
  return {width,height,frames:saved.numFrames(),maxMeanError}
}
