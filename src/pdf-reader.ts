import type { Card } from './file-card'
import type { Samples } from './file-media'

export async function pdfPreview(file: File, signal:AbortSignal) {
  if (file.size>12*1024*1024) throw Error('large')
  const bytes=new Uint8Array(await file.arrayBuffer())
  signal.throwIfAborted()
  return new Promise<Card|Samples>((resolve,reject)=>{
    const inline=document.querySelector<HTMLTemplateElement>('#pdf-source')?.content.textContent
    const url=inline ? URL.createObjectURL(new Blob([Uint8Array.from(atob(inline),c=>c.charCodeAt(0))],{type:'text/javascript'}))
                     : new URL('./pdf-reader.js',location.href).href
    let worker:Worker | undefined
    const timer=window.setTimeout(fail,7000)
    function stop() {
      clearTimeout(timer)
      signal.removeEventListener('abort',fail)
      worker?.terminate()
      if (inline) URL.revokeObjectURL(url)
    }
    function fail() { stop();reject(Error('invalid')) }
    try {
      worker=new Worker(url)
      signal.addEventListener('abort',fail,{once:true})
      worker.onerror=event=>{event.preventDefault();fail()}
      worker.onmessage=event=>{
        if (!('preview' in event.data)) return
        const value=event.data.preview
        stop()
        if (value) resolve(value)
        else reject(Error('invalid'))
      }
      worker.postMessage({kind:'preview',bytes},[bytes.buffer])
    } catch { fail() }
  })
}
