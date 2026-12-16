// The example goes through the same frame sampler and byte budget as a dropped file.
import { readFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
import { GifWriter } from 'omggif'
import gifenc from 'gifenc'

export function sampleGif() {
  const head = readFileSync('assets/icon.svg','utf8').split('</svg>')[0]
    .replace(/<rect [^>]*\/>/, '<rect width="100" height="100" fill="#fff5df"/>')
  const w = 128
  // [delay in 1/100 s, y offset, heart scale, expression]
  const poses = [[45,0,0,0],[8,0,0,1],[9,-2,.5,2],[12,-2,1,2],[13,-2,1.12,2],
                 [22,-2,1,2],[13,-2,.8,2],[9,0,.35,1],[12,0,0,0]]
  const frames = poses.map(([,dy,s,eye])=>{
    const eyes = eye===2 ? 'M26 51q6-11 13 0m22 0q7-11 13 0' : 'M27 51h11m24 0h11'
    const heart = '<path transform="translate(80 20) scale('+s+')" d="M0 14C-29 -4 -10 -20 0 -9C10 -20 29 -4 0 14Z" fill="#f15369" stroke="#fff8eb" stroke-width="3.5"/>'
    const scene = head.replace('<g stroke=', '<g transform="translate(0 '+dy+')" stroke=')
      .replace('M33 48v4m34-4v4',eye ? eyes : 'M33 48v4m34-4v4')+(s ? heart : '')+'</svg>'
    return new Uint8Array(new Resvg(scene,{fitTo:{mode:'width',value:w}}).render().pixels)
  })
  const sample = new Uint8Array(frames.length*w*w*4)
  frames.forEach((frame,i)=>sample.set(frame,i*w*w*4))
  const colors = gifenc.quantize(sample,64,{format:'rgb444'})
  const palette = colors.map(([r,g,b]) => (r<<16) | (g<<8) | b)
  while (palette.length < 64) palette.push(0)
  const bytes = new Uint8Array(sample.length)
  const writer = new GifWriter(bytes,w,w,{palette,loop:0})
  frames.forEach((frame,i)=>writer.addFrame(0,0,w,w,gifenc.applyPalette(frame,colors,'rgb444'),
    {delay:poses[i][0],disposal:1}))
  return bytes.slice(0,writer.end())
}
