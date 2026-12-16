import { cleanText, fileCard, type Card } from './file-card'

const textFormats = new Set('TXT MD MARKDOWN CSV TSV LOG RST JSON JSONL YAML YML XML CSS JS TS JSX TSX PY SQL JAVA CPP H C CS GO RS SH PS1 TOML INI SRT VTT'.split(' '))
const office = new Set('DOCX PPTX XLSX ODT ODP ODS ZIP'.split(' '))
export const isDocument = (label: string) => textFormats.has(label) || office.has(label)
const utf8 = new TextDecoder('utf-8',{fatal:true})
const xmlLimit = 1_500_000
const extOf = (file:File) => fileCard(file).label

function excerpt(label: string, pages: string[], kind:'text'|'slides'|'table'|'archive'='text'): Card {
  const parts=pages.map(s=>cleanText(s).slice(0,600)).filter(Boolean).slice(0,3)
  if (!parts.length) throw Error('empty')
  return {kind,label,pages:parts}
}

function plain(file: File, data: Uint8Array): Card {
  const label=extOf(file)
  const encoding=data[0]===255 && data[1]===254 ? 'utf-16le' : data[0]===254 && data[1]===255 ? 'utf-16be' : 'utf-8'
  const text=new TextDecoder(encoding,{fatal:true}).decode(data,{stream:data.length<file.size})
  if (/[\u0000-\u0008\u000e-\u001f]/.test(text)) throw Error('binary')
  const grid=label==='CSV' || label==='TSV'
  const lines=text.split(/\r?\n|\r/).map(line=>grid ? line.replace(/[,;\t]/g,'  |  ') : line)
    .map(cleanText).filter(Boolean).slice(0,12)
  return excerpt(label,[lines.slice(0,6).join('\n'),lines.slice(6).join('\n')],grid?'table':'text')
}

// Read the central directory only. No paths are created and no embedded
// programs, links, macros or images are loaded from an Office document.
type Item = {name:string; method:number; length:number; original:number; location:number; crc:number}
function directory(data: Uint8Array) {
  const view=new DataView(data.buffer,data.byteOffset,data.length)
  const u16=(i:number)=>view.getUint16(i,true)
  const u32=(i:number)=>view.getUint32(i,true)
  let end=data.length-22
  const min=Math.max(0,end-65535)
  while (end>=min && u32(end)!==0x06054b50) end--
  if (end<min || end+22+u16(end+20)!==data.length || u32(end+4)!==0) throw Error('archive')
  let pos=u32(end+16)
  const total=u16(end+10)
  if (total>1500 || total!==u16(end+8) || pos+u32(end+12)!==end) throw Error('archive')
  const boundary=pos
  const items=new Map<string,Item>()
  for (let i=0; i<total; i++) {
    if (pos+46>end || u32(pos)!==0x02014b50 || (u16(pos+8)&1)) throw Error('archive')
    const n=u16(pos+28)
    if (!n || n>1024) throw Error('archive')
    const name=utf8.decode(data.subarray(pos+46,pos+46+n))
    if (/[\0\\]|(?:^|\/)\.\.(?:\/|$)|^\/|^[a-z]:/i.test(name) || items.has(name)) throw Error('archive')
    const item={name,method:u16(pos+10),crc:u32(pos+16),length:u32(pos+20),original:u32(pos+24),location:u32(pos+42)}
    if (item.location+30>boundary) throw Error('archive')
    items.set(name,item)
    pos+=46+n+u16(pos+30)+u16(pos+32)
  }
  if (pos!==end) throw Error('archive')
  let room=3_000_000
  async function xml(path:string,signal:AbortSignal) {
    const entry=items.get(path)
    if (!entry || entry.original>xmlLimit || entry.original>room || entry.length>xmlLimit ||
        entry.original>65536+entry.length*200) throw Error('archive')
    room-=entry.original
    const i=entry.location,n=u16(i+26)
    if (u32(i)!==0x04034b50 || u16(i+8)!==entry.method || (u16(i+6)&1) ||
      utf8.decode(data.subarray(i+30,i+30+n))!==path) throw Error('archive')
    const start=i+30+n+u16(i+28)
    if (start+entry.length>boundary) throw Error('archive')
    const compressed=data.slice(start,start+entry.length)
    const bytes=new Uint8Array(entry.original)
    if (entry.method===0 && entry.length===entry.original) bytes.set(compressed)
    else if (entry.method===8) {
      const reader=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
      let pos=0
      try {
        for (;;) {
          signal.throwIfAborted()
          const {done,value}=await reader.read()
          if (done) break
          if (pos+value.length>bytes.length) throw Error('archive')
          bytes.set(value,pos)
          pos+=value.length
        }
      } finally { void reader.cancel().catch(()=>{}) }
      if (pos!==bytes.length) throw Error('archive')
    } else throw Error('archive')
    let crc=0xffffffff
    for (const value of bytes) {
      crc^=value
      for (let b=0;b<8;b++) crc=(crc>>>1)^((crc&1)?0xedb88320:0)
    }
    if (((~crc)>>>0)!==entry.crc) throw Error('archive')
    const source=utf8.decode(bytes)
    // Parse as detached XML. Disallow entities and processing instructions.
    if (/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(source) || (source.match(/</g)?.length??0)>55000) throw Error('archive')
    const doc=new DOMParser().parseFromString(source,'application/xml')
    if (doc.getElementsByTagName('parsererror').length) throw Error('archive')
    return doc
  }
  return {items,xml}
}

const nodes=(node:Document|Element,name:string,limit=50)=>Array.from(node.getElementsByTagNameNS('*',name)).slice(0,limit)
const textNodes=(node:Element)=>nodes(node,'t',80).map(t=>t.textContent?.slice(0,300)??'').join('')
function visible(p:Element) {
  // Exclude common speaker notes, annotations, deleted passages and hidden
  // shapes. Documents with custom styles still need a human preview check.
  for (let el:Element|null=p;el;el=el.parentElement) {
    if (['notes','annotation','tracked-changes','deletion','del','delText','hidden-text','hidden-paragraph'].includes(el.localName) ||
        ['none','false'].includes(el.getAttribute('presentation:visibility')??'') ||
        ['none','false'].includes(el.getAttribute('table:display')??'') ||
        ['collapse','filter'].includes(el.getAttribute('table:visibility')??'') ||
        el.getAttribute('text:display')==='none' ||
        (el.localName==='sp' && nodes(el,'cNvPr',1).some(hidden))) return false
  }
  return true
}
const paragraphs=(doc:Document|Element)=>nodes(doc,'p',30)
  .filter(p=>visible(p) && !nodes(p,'vanish',1).length && !nodes(p,'webHidden',1).length && !nodes(p,'del',1).length)
  .map(textNodes).filter(Boolean).join('\n')
const hidden=(el:Element)=>/^(true|1)$/i.test(el.getAttribute('hidden')||'')
async function officeCard(file:File, signal:AbortSignal) {
  const label=extOf(file)
  if (file.size>32*1024*1024) throw Error('large')
  const data=new Uint8Array(await file.arrayBuffer())
  signal.throwIfAborted()
  if (data[0]!==0x50 || data[1]!==0x4b) throw Error('archive')
  const {items,xml}=directory(data)
  if (label==='ZIP') {
    const types=new Map<string,number>()
    for (const name of items.keys()) {
      if (name.endsWith('/') || name.startsWith('__MACOSX/') || name.split('/').some(v=>v.startsWith('.'))) continue
      const suffix=/\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toUpperCase() || 'FILE'
      types.set(suffix,(types.get(suffix)||0)+1)
    }
    const rows=Array.from(types).sort((a,b)=>b[1]-a[1]).map(([ext,n])=>ext+' × '+n)
    return excerpt('ZIP',[rows.slice(0,5).join('\n'),rows.slice(5,10).join('\n')],'archive')
  }
  if (Array.from(items.keys()).some(k=>/vbaProject\.bin$/i.test(k))) throw Error('archive')
  if (label==='DOCX') return excerpt(label,[paragraphs(await xml('word/document.xml',signal))])
  if (label==='PPTX') {
    const slides=Array.from(items.keys()).filter(k=>/^ppt\/slides\/slide\d{1,6}\.xml$/.test(k))
      .sort((a,b)=>Number(a.match(/\d+/)![0])-Number(b.match(/\d+/)![0]))
    const pages:string[]=[]
    for (const path of slides.slice(0,6)) {
      const doc=await xml(path,signal)
      if (/^(0|false)$/i.test(doc.documentElement.getAttribute('show')||'')) continue
      const text=paragraphs(doc)
      if (text) pages.push(text)
      if (pages.length===3) break
    }
    return excerpt(label,pages,'slides')
  }
  if (label==='XLSX') {
    const book=await xml('xl/workbook.xml',signal)
    const sheet=nodes(book,'sheet').find(s=>!s.hasAttribute('state') || s.getAttribute('state')==='visible')
    if (!sheet) throw Error('empty')
    const id=sheet.getAttribute('r:id')
    const rels=await xml('xl/_rels/workbook.xml.rels',signal)
    const rel=nodes(rels,'Relationship',200).find(r=>!!id && r.getAttribute('Id')===id && !r.hasAttribute('TargetMode'))
    const path=rel?.getAttribute('Target')?.replace(/^\/xl\//,'')
    if (!path || !/^worksheets\/sheet\d{1,6}\.xml$/.test(path)) throw Error('archive')
    const tab=await xml('xl/'+path,signal)
    if (nodes(tab,'col',1000).some(hidden)) throw Error('hidden')
    const strings=items.has('xl/sharedStrings.xml') ? nodes(await xml('xl/sharedStrings.xml',signal),'si',5000) : []
    const rows=nodes(tab,'row',35).filter(r=>!hidden(r)).map(row=>nodes(row,'c',5).map(cell=>{
      if (nodes(cell,'f',1).length) return ''
      const value=nodes(cell,'v',1)[0]?.textContent??''
      if (cell.getAttribute('t')==='s') {
        const key=/^\d+$/.test(value) ? Number(value) : -1
        return strings[key] ? textNodes(strings[key]) : ''
      }
      return cell.getAttribute('t')==='inlineStr' ? textNodes(cell) : value
    }).filter(Boolean).join(' | ')).filter(Boolean)
    return excerpt(label,[rows.slice(0,6).join('\n'),rows.slice(6,12).join('\n')],'table')
  }
  const odf=await xml('content.xml',signal)
  const strings=(el:Document|Element)=>nodes(el,'p',35)
    .filter(n=>visible(n) && !nodes(n,'annotation',1).length && !nodes(n,'hidden-text',1).length && !nodes(n,'hidden-paragraph',1).length)
    .map(n=>n.textContent?.slice(0,300)??'').join('\n')
  return label==='ODP' ? excerpt(label,nodes(odf,'page',3).map(strings),'slides')
    : excerpt(label,[strings(odf)],label==='ODS' ? 'table':'text')
}

export async function documentCard(file:File, signal:AbortSignal) {
  const label=extOf(file)
  if (office.has(label)) return officeCard(file,signal)
  if (!textFormats.has(label)) throw Error('format')
  return plain(file,new Uint8Array(await file.slice(0,12288).arrayBuffer()))
}
