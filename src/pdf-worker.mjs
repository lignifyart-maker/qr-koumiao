// PDF.js runs entirely inside this disposable worker. It receives only bytes.
// There is no embedded PDF viewer, scripting sandbox, URL loader or annotation UI.
import { getDocument, AnnotationMode } from 'pdfjs-dist/build/pdf.mjs'
import 'pdfjs-dist/build/pdf.worker.mjs'

globalThis.fetch = () => Promise.reject(new Error('No external PDF resources'))
class LocalMaps {
  async fetch({kind,filename}) {
    if (kind!=='cMapUrl' || !Object.hasOwn(PDF_CMAPS,filename)) throw Error('Unavailable local font data')
    return Uint8Array.from(atob(PDF_CMAPS[filename]),c=>c.charCodeAt(0))
  }
}
globalThis.onmessage = async event => {
  if (event.data?.kind!=='preview') return
  let task
  try {
    const data=event.data.bytes
    if (!(data instanceof Uint8Array) || data.length>12*1024*1024) throw Error('size')
    const ownerDocument={
      baseURI:'about:blank',
      createElement(tag) {
        if (tag!=='canvas') throw Error('canvas only')
        return new OffscreenCanvas(1,1)
      }
    }
    task=getDocument({
      data,ownerDocument,BinaryDataFactory:LocalMaps,disableFontFace:true,useSystemFonts:false,
      enableXfa:false, disableAutoFetch:true, disableRange:true, disableStream:true, useWorkerFetch:false,
      isEvalSupported:false, useWasm:false, maxImageSize:12000000, canvasMaxAreaInBytes:48000000,
      verbosity:0
    })
    const doc=await task.promise
    const pages=[]
    for (let i=1; i<=Math.min(2,doc.numPages); i++) {
      const page=await doc.getPage(i)
      const stream=page.streamTextContent().getReader()
      let excerpt=''
      try {
        while (excerpt.length<400) {
          const {done,value}=await stream.read()
          if (done) break
          for (const item of value.items) {
            if (typeof item.str==='string') excerpt+=item.str.slice(0,400)+(item.hasEOL?'\n':'')
            if (excerpt.length>=400) break
          }
        }
      } finally { void stream.cancel().catch(()=>{}) }
      if (excerpt.trim()) pages.push(excerpt.trim().slice(0,400))
      page.cleanup()
    }
    if (pages.length) {
      self.postMessage({preview:{kind:'slides',label:'PDF',pages}})
      return
    }
    const page=await doc.getPage(1)
    const natural=page.getViewport({scale:1})
    const viewport=page.getViewport({scale:96/Math.max(natural.width,natural.height)})
    const width=Math.max(1,Math.round(viewport.width)),height=Math.max(1,Math.round(viewport.height))
    if (!Number.isFinite(width*height) || width>96 || height>96) throw Error('size')
    const canvas=new OffscreenCanvas(width,height)
    const ctx=canvas.getContext('2d',{alpha:false})
    await page.render({canvas,canvasContext:ctx,viewport,background:'#fff',annotationMode:AnnotationMode.DISABLE}).promise
    const pixels=new Uint8Array(ctx.getImageData(0,0,width,height).data.buffer)
    if (!pixels.some(v=>v<245)) throw Error('empty')
    self.postMessage({preview:{data:pixels,width,height,delays:[100]}},[pixels.buffer])
  } catch {
    self.postMessage({preview:null})
  } finally {
    void task?.destroy().catch(()=>{})
  }
}
