import { parseLink, makePrint, type Print, type Problem } from './qr'
import { Speaker } from './sounds'
import { illustrate } from './motion'
import { setupGuide } from './guide'
import { setupPocket } from './pocket'

declare const PUBLIC_HOME: string
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const input = get<HTMLInputElement>('url')
const canvas = get<HTMLCanvasElement>('code')
const art = get('art')
const copy = get('copy')
const share = get('share')
const enlarge = document.querySelector<HTMLElement>('.print')!
const scan = get<HTMLDialogElement>('scan-view')
const scanImage = get<HTMLImageElement>('scan-image')
const scanURL = get<HTMLInputElement>('scan-url')
const speaker = new Speaker()
const motion = illustrate(art, speaker)
const prefs = {
  read(key: string) { try { return localStorage.getItem('qr-koumiao:' + key) } catch { return null } },
  write(key: string, value: string) {
    try { localStorage.setItem('qr-koumiao:' + key,value) } catch { /* Optional in private browsing. */ }
  },
}
let en = (prefs.read('lang') ?? (navigator.languages.some(lang => /^zh/i.test(lang)) ? 'zh' : 'en')) === 'en'
const t = (zh: string, english: string) => en ? english : zh
let current: Print | undefined
let problem: Problem = 'empty'
let request = 0
let noticeTimer = 0
let typingTimer = 0
let copyTimer = 0
let composition = false
const guide = setupGuide(t, PUBLIC_HOME)
const media = setupPocket(t,render,() => speaker.play('clear'),supply)
const originals = new Map<Element,string>()
for (const el of document.querySelectorAll('[data-en]')) originals.set(el, el.textContent!)

function soundUI() {
  const label = t('音效','Sound')
  get('sound').title = label + t(speaker.enabled ? '開' : '關', speaker.enabled ? ' on' : ' off')
  get('sound').setAttribute('aria-label', label)
  get('sound').setAttribute('aria-pressed', String(speaker.enabled))
  get('sound').querySelector('use')!.setAttribute('href',speaker.enabled ? '#i-volume' : '#i-mute')
}
function caption() {
  if (media.active) {
    const side = current && current.cells-8
    get('grid-size').textContent = side ? 'QR · '+side+' × '+side : ''
    get('caption').textContent = current ? t('點我放大掃碼','Tap to enlarge') : t('等你放個檔案','Drop a file')
    canvas.setAttribute('aria-label',t('檔案預覽 QR Code','File preview QR code'))
    return
  }
  get('caption').textContent = current?.host ?? t('等你貼上網址', 'Waiting for a link')
  canvas.setAttribute('aria-label', t('QR Code，連往 ','QR code for ') + (current?.host ?? ''))
}
function language() {
  const root = document.documentElement
  root.lang = en ? 'en' : 'zh-Hant'
  document.title = t('QR口苗 — 貼上網址，拍出 QR Code','QR口苗 — A tiny, private QR code generator')
  for (const [el, original] of originals) el.textContent = en ? el.getAttribute('data-en') : original
  const button = get('language')
  button.lang = en ? 'zh-Hant' : 'en'
  button.title = en ? '繁體中文' : 'English'
  button.setAttribute('aria-label',button.title)
  button.querySelector('span')!.textContent = en ? '中' : 'EN'
  input.placeholder = t('貼上或輸入網址','Paste or type a link')
  input.setAttribute('aria-label',input.placeholder)
  get('clear').setAttribute('aria-label',t('清空網址','Clear link'))
  get('more').setAttribute('aria-label',t('更多下載格式','More download formats'))
  get('close').setAttribute('aria-label',t('關閉','Close'))
  get('scan-close').setAttribute('aria-label',t('關閉','Close'))
  enlarge.setAttribute('aria-label',t('放大 QR Code','Enlarge QR code'))
  get('pet').setAttribute('aria-label',t('摸摸貓咪','Pet the cat'))
  copy.hidden = !navigator.clipboard?.write || !window.ClipboardItem
  soundUI()
  media.update()
  caption()
  resetCopy()
  guide.translate()
  cancelNotice()
  if (problem !== 'empty' && !current) explain()
}
function cancelNotice() {
  clearTimeout(noticeTimer)
  get('notice').hidden = true
  get('example').hidden = media.active || Boolean(current) || input.value.trim().length !== 0
}
function say(text: string, error = false, ms = 0) {
  cancelNotice()
  get('example').hidden = true
  get('notice').hidden = false
  get('notice').textContent = text
  get('notice').classList.toggle('error',error)
  if (ms) noticeTimer = window.setTimeout(() => {
    cancelNotice()
    if (!current) explain()
  },ms)
}
function explain() {
  if (current || problem === 'empty') return
  input.setAttribute('aria-invalid','true')
  get('field').classList.add('is-invalid')
  say(problem === 'long'
    ? t('網址太長，請換個較短的連結。','This address is too long for a QR code. Try a shorter one.')
    : t('請貼上有效網址，例如 https://example.com','Enter a web address such as https://example.com'), true)
}
function resetCopy() {
  clearTimeout(copyTimer)
  copy.classList.remove('done')
  copy.querySelector('use')!.setAttribute('href','#i-copy')
  copy.querySelector('span')!.textContent = media.active ? t('複製 QR','Copy QR') : t('複製圖片','Copy image')
}
function formats(open: boolean) {
  const list = get('formats')
  get('more').setAttribute('aria-expanded',String(open))
  list.hidden = !open
  if (open) {
    list.classList.remove('above')
    list.classList.toggle('above',list.getBoundingClientRect().bottom > innerHeight - 6)
  }
}

function render(feedback: boolean) {
  request++
  clearTimeout(typingTimer)
  resetCopy()
  formats(false)
  input.removeAttribute('aria-invalid')
  get('field').classList.remove('is-invalid')
  motion.rest()
  current = undefined
  const link = media.active ? (media.packed ? {payload:media.packed.payload,host:''} : 'empty') : parseLink(input.value)
  if (typeof link === 'string') problem = link
  else {
    try { current = makePrint(link, canvas) }
    catch { problem = 'long' }
  }
  if (!current) {
    canvas.width = canvas.height = 1
    if (!feedback && input.value && !media.active) typingTimer = window.setTimeout(explain,580)
  }
  canvas.hidden = !current
  enlarge.tabIndex = current ? 0 : -1
  if (current) enlarge.setAttribute('role','button')
  else enlarge.removeAttribute('role')
  art.querySelector<SVGElement>('.sample')!.style.display = current ? 'none' : ''
  art.classList.toggle('printed',!!current)
  get('actions').hidden = !current
  get('clear').hidden = !input.value
  media.update()
  caption()
  cancelNotice()
  if (current && feedback) motion.stamp()
  else if (!current && feedback) explain()
}
function supply(value: string, feedback = true) {
  media.leave()
  input.value = value.trim()
  render(feedback)
  if (current) input.blur()
}

get('language').onclick = () => {
  en = !en
  prefs.write('lang',en ? 'en' : 'zh')
  language()
}
speaker.enabled = prefs.read('sound') !== 'off'
for (const name of ['pointerup','keydown','click','drop','paste']) document.addEventListener(name,speaker.unlock,{capture:true, passive:true})
document.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') speaker.unlock()
}, {capture:true,passive:true})
get('sound').onclick = () => {
  speaker.enabled = !speaker.enabled
  prefs.write('sound',speaker.enabled ? 'on' : 'off')
  soundUI()
  if (!speaker.enabled) { speaker.stop(); return }
  speaker.unlock()
  speaker.play('touch')
}
get('pet').onclick = () => { motion.cheer(true); speaker.play('pet') }
get('demo').onclick = () => supply(PUBLIC_HOME)
get('clear').onclick = () => {
  supply('')
  speaker.play('clear')
  input.focus()
}
input.addEventListener('compositionstart', () => { composition = true })
input.addEventListener('compositionend', () => { composition = false; render(false) })
input.oninput = e => {
  if (composition) return
  const pasted = (e as InputEvent).inputType === 'insertFromPaste'
  render(pasted)
}
input.onblur = () => { if (!current && !composition) explain() }
input.onkeydown = event => {
  if (event.key === 'Enter' && !event.isComposing) {
    event.preventDefault()
    render(true)
    if (current) input.blur()
  }
}
// Paste is a replace operation, even if an earlier address is still in the field.
document.addEventListener('paste',event => {
  if (document.querySelector('dialog[open]') || event.defaultPrevented) return
  if (event.clipboardData?.files?.length) {
    event.preventDefault()
    media.receive(event.clipboardData.files)
    return
  }
  const value = event.clipboardData?.getData('text/plain')
  if (!value) return
  event.preventDefault()
  supply(value)
})
get('paste').onclick = async () => {
  const ticket = ++request
  try {
    const value = await navigator.clipboard.readText()
    if (ticket !== request) return
    if (!value.trim()) throw new Error()
    supply(value)
  } catch {
    if (ticket !== request) return
    input.focus()
    input.select()
    say(t('請長按輸入框貼上，或用 Ctrl / ⌘ + V。','Long-press to paste or use Ctrl / ⌘ + V.'),false,4500)
  }
}

function download(data: Blob, ext: 'png' | 'svg') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(data)
  a.download = 'qr-koumiao.' + ext
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(a.href),60000)
  speaker.play('save')
}
function failure() {
  say(t('請點圖片放大後長按儲存，或下載 SVG。','Open the image and long-press to save, or download the SVG.'),true,4000)
}
get('download').onclick = async () => {
  const image = current
  if (!image) return
  try {
    const blob = await image.png
    if (current === image) download(blob,'png')
  } catch { if (image === current) failure() }
}
get('svg-download').onclick = () => {
  formats(false)
  if (current) download(current.svg,'svg')
  get('more').focus()
}
get('more').onclick = () => formats(get('formats').hidden)
document.addEventListener('click',ev => {
  if (!(ev.target as Element).closest('.format')) formats(false)
})
document.addEventListener('focusin',ev => {
  if (!(ev.target as Element).closest('.format')) formats(false)
})
document.addEventListener('keydown',ev => {
  if (ev.key === 'Escape' && !get('formats').hidden) { formats(false); get('more').focus() }
})
copy.onclick = async () => {
  const image = current
  if (!image) return
  try {
    // Passing a promise inside ClipboardItem preserves the initiating click on Safari.
    await navigator.clipboard.write([new ClipboardItem({ 'image/png':image.png })])
    if (image !== current) return
    resetCopy()
    cancelNotice()
    copy.classList.add('done')
    copy.querySelector('use')!.setAttribute('href','#i-check')
    copy.querySelector('span')!.textContent = t('已複製','Copied')
    copyTimer = window.setTimeout(resetCopy,1400)
    motion.cheer(false)
    speaker.play('copy')
  } catch { if (image === current) failure() }
}
// Whole device pixels per module keep dense codes sharp in the enlarged view.
function fitScan() {
  if (!scan.open || !current || !media.active) return
  const dpr = devicePixelRatio || 1
  const limit = Math.min(scan.clientWidth - 2, Math.max(270,innerHeight-231))
  const unit = Math.floor(limit*dpr/current.cells)
  const size = unit>=2 ? unit*current.cells/dpr : limit
  scanImage.style.width = size + 'px'
  scanImage.style.setProperty('--edge', (Math.round(size*dpr)%2)/dpr+'px')
  scanImage.style.transform = 'none'
  const {x,y} = scanImage.getBoundingClientRect()
  scanImage.style.transform = 'translate('+(Math.round(x*dpr)/dpr-x)+'px,'+(Math.round(y*dpr)/dpr-y)+'px)'
}
window.addEventListener('resize',fitScan)
scan.addEventListener('animationend',fitScan)
async function showScan() {
  const image = current
  if (!image || scan.open) return
  const blob = await image.png.catch(() => undefined)
  if (image !== current || scan.open) return
  scanImage.src = blob ? URL.createObjectURL(blob) : canvas.toDataURL()
  scanURL.value = image.payload
  get('scan-note').hidden = true
  get('save-scan').hidden = !blob
  get('scan-tip').hidden = false
  get('scan-tip').textContent = media.active
    ? t('掃碼後核對網域再開啟。看預覽不用登入。','Check the address before opening. No sign-in is needed.')
    : t('掃碼前請確認網址是你信任的網站。','Check that you trust the destination before opening.')+' '+image.host
  scan.classList.toggle('dense',media.active)
  scan.showModal()
  fitScan()
}
enlarge.onclick = showScan
get('caption').onclick = () => { if (media.active) void showScan() }
enlarge.onkeydown = ev => {
  if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); void showScan() }
}
get('scan-close').onclick = () => scan.close()
scan.onclick = e => { if (e.target === scan) scan.close() }
scan.onclose = () => {
  if (scanImage.src.startsWith('blob:')) URL.revokeObjectURL(scanImage.src)
  scanImage.removeAttribute('src')
  scanImage.removeAttribute('style')
  scanURL.value = ''
}
get('save-scan').onclick = () => get('download').click()
get('copy-link').onclick = async () => {
  const note = get('scan-note')
  try {
    await navigator.clipboard.writeText(scanURL.value)
    speaker.play('copy')
    note.textContent = t('已複製網址','Link copied')
  } catch {
    scanURL.focus()
    scanURL.select()
    note.textContent = t('已選取網址，請手動複製。','Link selected. Use the copy command.')
  }
  note.hidden = false
}
share.onclick = async () => {
  const image = current
  if (!image) return
  try {
    const files = [new File([await image.png],'qr-koumiao.png',{type:'image/png'})]
    if (image !== current) return
    if (!navigator.share || !navigator.canShare?.({files})) { await showScan(); return }
    await navigator.share({files})
  } catch (e) {
    if ((e as Error)?.name !== 'AbortError' && image === current) await showScan()
  }
}

language()
if (!location.hash && document.documentElement.dataset.start==='media') get('media-mode').click()
media.route()
// Shortcuts put the encoded URL after #. Never send it to the static web host.
if (location.hash.startsWith('#url=')) {
  const incoming = location.hash.slice(5)
  try { history.replaceState(null,'',location.pathname + location.search) } catch { /* Local file */ }
  try { supply(decodeURIComponent(incoming)) }
  catch { say(t('這個捷徑的網址不完整。','The shortcut link is incomplete.'),true) }
}
