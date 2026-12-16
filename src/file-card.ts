import { checksum, digits, unpackDigits } from './compact'

export type Card =
  | { kind:'file'; label:string; size:number }
  | { kind:'wave'; label:string; seconds:number; peaks:number[] }
  | { kind:'text'|'slides'|'table'|'archive'; label:string; pages:string[] }

const kinds = ['file','wave','text','slides','table','archive'] as const
const utf8 = new TextEncoder()
const strict = new TextDecoder('utf-8',{fatal:true})
const validLabel = /^[A-Z0-9]{1,8}$/
export const cleanText = (s: string) => s.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,' ')
  .replace(/[^\S\n]+/g,' ').replace(/ *\n+ */g,'\n').trim()
export function fileCard(file: File): Card {
  const ext = file.name.lastIndexOf('.')>0 ? file.name.split('.').pop()!.toUpperCase() : ''
  return {kind:'file',label:validLabel.test(ext) ? ext : 'FILE',size:file.size}
}
function truncate(s: string, budget: number) {
  let text = ''
  for (const c of s) {
    const n = utf8.encode(c).length
    if (n>budget) break
    text += c
    budget-=n
  }
  return text.trim()
}

// A file card contains a closed set of drawing parameters only. No original
// file, path, executable data, markup, URI or external asset is interpreted.
export function packCard(card: Card, limit: number) {
  if (!validLabel.test(card.label) || limit<32) throw Error('fit')
  const header = [0xf1,kinds.indexOf(card.kind),card.label.length,...utf8.encode(card.label)]
  const room = Math.min(155,limit)-header.length-2
  let data: number[]
  if (card.kind==='file') data=Array.from(utf8.encode(String(card.size)))
  else if (card.kind==='wave') {
    const sec=Math.min(65535,Math.max(0,Math.round(card.seconds)))
    data=[sec>>8,sec&255,...card.peaks]
  } else {
    const pages=card.pages.slice(0,3).map(cleanText).filter(Boolean)
    if (!pages.length) throw Error('empty')
    const perPage=Math.floor((room+1)/pages.length)-1
    data=Array.from(utf8.encode(pages.map(page=>truncate(page,perPage)).join('\f')))
  }
  if (data.length>room) throw Error('fit')
  const bytes=Uint8Array.from([...header,...data,0,0])
  const sum=checksum(bytes.subarray(0,-2))
  bytes[bytes.length-2]=sum>>8
  bytes[bytes.length-1]=sum&255
  return digits(bytes)
}

export function readCard(text: string): Card {
  const buf=unpackDigits(text), end=buf.length-2
  if (buf.length<7 || buf.length>155 || buf[0]!==0xf1 || checksum(buf.subarray(0,end))!==((buf[end]<<8)|buf[end+1])) throw Error('code')
  const kind=kinds[buf[1]]
  const label=strict.decode(buf.subarray(3,3+buf[2]))
  const data=buf.subarray(3+buf[2],end)
  if (!kind || !validLabel.test(label) || label.length!==buf[2] || !data.length) throw Error('code')
  if (kind==='wave') {
    if (data.length!==50) throw Error('code')
    return {kind,label,seconds:data[0]*256+data[1],peaks:Array.from(data.subarray(2))}
  }
  const content=strict.decode(data)
  if (kind==='file') {
    if (!/^\d{1,16}$/.test(content) || !Number.isSafeInteger(Number(content))) throw Error('code')
    return {kind,label,size:Number(content)}
  }
  const pages=content.split('\f')
  if (pages.length>3 || pages.some(s=>!s || cleanText(s)!==s)) throw Error('code')
  return {kind,label,pages}
}

function sizeLabel(bytes:number) {
  let n=bytes,i=0
  while (n>=1024 && i<4) { n/=1024; i++ }
  return (i ? Number(n.toFixed(1)) : n)+' '+['B','KB','MB','GB','TB'][i]
}

function wrap(ctx:CanvasRenderingContext2D, text:string) {
  const rows:string[]=[]
  let orphan=false
  for (const paragraph of text.split('\n')) {
    let line=''
    const start=rows.length
    for (const c of paragraph) {
      if (line && ctx.measureText(line+c).width>278) {
        const split=line.lastIndexOf(' ')
        const english=/[a-z0-9]$/i.test(line) && /[a-z0-9]/i.test(c)
        if (english && split>=line.length*.45) {
          rows.push(line.slice(0,split).trim())
          line=line.slice(split+1)
        } else {
          rows.push(line.trim())
          line=''
        }
      }
      line+=c
    }
    if (rows.length>start && (ctx.measureText(line.trim()).width<80 || /^[。，、？！：；…,.!?]/.test(line))) orphan=true
    if (line.trim()) rows.push(line.trim())
  }
  return {rows,orphan}
}

// The recipient draws the same compact excerpt at reading size. All text is
// drawn with canvas APIs. It never becomes HTML, a link or a spreadsheet.
export function drawCard(card: Card) {
  const canvas=document.createElement('canvas')
  const width=canvas.width=340, height=canvas.height=340
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})!
  const count=card.kind==='wave' ? 6 : 'pages' in card && card.pages.length>1 ? card.pages.length : 3
  const rgba=new Uint8Array(count*width*height*4)
  const delays:number[]=[]
  const ink='#402a22'
  const accent=card.kind==='table' ? '#287862' : card.kind==='wave' ? '#6a50aa' : card.kind==='text' ? '#295f89' : '#aa4722'
  const bg=card.kind==='table' ? '#e1f4e9' : card.kind==='wave' ? '#eee8ff' : card.kind==='text' ? '#e7f2fc' : '#ffe5c9'
  const font=(size:number,weight=650)=>{ctx.font=weight+' '+size+'px system-ui, sans-serif'}
  function box(x:number,y:number,w:number,h:number,r:number,color:string) {
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r)
    ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.fill()
  }
  function paw(x:number,y:number,scale:number) {
    ctx.save()
    ctx.translate(x,y);ctx.scale(scale,scale);ctx.rotate(-.14)
    ctx.fillStyle=accent
    for (const [ox,oy,r] of [[-8,-3,2.7],[-3,-8,2.7],[3,-8,2.7],[8,-3,2.7],[0,3,6.7]]) {
      ctx.beginPath();ctx.ellipse(ox,oy,r,r*.95,0,0,Math.PI*2);ctx.fill()
    }
    ctx.restore()
  }
  ctx.textBaseline='middle'
  for (let i=0;i<count;i++) {
    ctx.fillStyle='#fffaf1';ctx.fillRect(0,0,width,height)
    ctx.textAlign='left'
    font(17,750)
    box(23,22,Math.ceil(ctx.measureText(card.label).width)+28,34,12,bg)
    ctx.fillStyle=accent;ctx.fillText(card.label,37,39)
    ctx.textAlign='right'
    if ('pages' in card && card.pages.length>1) {
      ctx.fillStyle=accent; font(16); ctx.fillText((i+1)+' / '+count,314,40)
    } else paw(296,39,1.25)
    ctx.fillStyle='#eedfcf';ctx.fillRect(24,72,292,2)
    if (card.kind==='wave') {
      for (let j=0;j<48;j++) {
        const h=5+card.peaks[j]*.48
        box(27+j*6,163-h/2,4,h,2,j<(i+1)*8 ? accent : '#cbb4ed')
      }
      ctx.textAlign='center';ctx.fillStyle=ink;font(26)
      ctx.fillText(Math.floor(card.seconds/60)+':'+String(card.seconds%60).padStart(2,'0'),170,257)
      delays.push(22)
    } else if (card.kind==='file') {
      ctx.save();ctx.translate(170,158);ctx.rotate([-.05,0,.05][i])
      box(-49,-60,98,120,14,accent);box(-45,-56,90,112,11,bg)
      paw(0,0,2.4);ctx.restore()
      ctx.textAlign='center';ctx.fillStyle=ink;font(28,750);ctx.fillText(sizeLabel(card.size),170,260)
      delays.push([55,45,55][i])
    } else {
      const text=card.pages[i%card.pages.length]
      let px=30
      font(px)
      let layout=wrap(ctx,text)
      while (px>16 && (layout.rows.length*px*1.35>202 || (layout.orphan && px>23))) {
        px--;font(px);layout=wrap(ctx,text)
      }
      const lines=layout.rows
      const max=Math.floor(202/(px*1.35))
      if (lines.length>max) { lines.length=max;lines[max-1]=lines[max-1].slice(0,-1)+'…' }
      ctx.textAlign='left'
      const step=Math.min(px*1.55,202/lines.length),top=184-(lines.length-1)*step/2
      const cells=lines.map(line=>line.split(' | '))
      const columns=cells[0].length
      const aligned=card.kind==='table' && columns>1 && columns<=5 && cells.every(row=>row.length===columns)
      const widths=Array.from({length:columns},(_,k)=>Math.max(...cells.map(row=>ctx.measureText(row[k]||'').width)))
      const total=widths.reduce((a,b)=>a+b,0)
      const gap=16
      const factor=Math.min(1,(278-gap*(columns-1))/Math.max(1,total))
      lines.forEach((row,j)=>{
        if (card.kind==='table' && j%2===0) box(23,top+j*step-step/2+1,294,step-2,6,bg)
        ctx.fillStyle=j===0 && lines.length>1 ? accent : ink
        if (aligned) {
          let x=31
          for (let k=0;k<columns;k++) {
            ctx.fillText(cells[j][k],x,top+j*step,widths[k]*factor)
            x+=widths[k]*factor+gap
          }
        } else ctx.fillText(row,31,top+j*step,278)
      })
      delays.push(card.pages.length>1 ? 220 : [72,72,132][i])
    }
    box(24,308,292,7,3.5,bg)
    box(24,308,292*(i+1)/count,7,3.5,accent)
    rgba.set(ctx.getImageData(0,0,width,height).data,i*width*height*4)
  }
  return {data:rgba,width,height,delays}
}
