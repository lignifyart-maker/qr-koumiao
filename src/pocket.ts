import { gifDownload, processFile, sample, unpack, type Pocket } from './media'

declare const PUBLIC_HOME: string
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const file = get<HTMLInputElement>('media-file')
const info = get<HTMLInputElement>('info-only')
const reader = get<HTMLInputElement>('qr-file')
const viewer = get<HTMLDialogElement>('viewer')
const photo = get<HTMLImageElement>('view-image')
const zoom = get<HTMLButtonElement>('view-zoom')
const save = get<HTMLAnchorElement>('save-media')
const saveLabel = save.querySelector('span')!
const mini = get<HTMLImageElement>('mini')
const veil = get('drop-veil')
const reduced = matchMedia('(prefers-reduced-motion:reduce)')

export function setupPocket(t: (zh:string,en:string)=>string, render: (feedback:boolean)=>void, clearSound: ()=>void, supply:(url:string)=>void) {
  let active = false, reading = false
  let packed: Pocket | undefined
  let job: AbortController | undefined
  let download: AbortController | undefined
  let error = ''
  let playing = !reduced.matches
  let inputFile: File | undefined
  let compact = true

  function problem() {
    switch (error) {
      case 'format': return t('圖片格式和檔案內容不符。可以改用「只顯示資訊」。','Image format does not match. Try Info only.')
      case 'large': return t('檔案太大或影格太多。請試試 32 MB 以內、尺寸更小或更短的檔案。','Too large or too many frames. Try a shorter or smaller file up to 32 MB.')
      case 'animated': return t('這是其他格式的動圖。請先轉成 GIF，才能保留動作。','To keep the animation, convert this file to GIF first.')
      case 'motion': return t('縮小後看不出動作，請換一張動作更明顯的 GIF。','No movement survived shrinking. Try a GIF with more visible motion.')
      case 'fit': return t('縮小後仍然放不進一張碼，請換張圖試試。','This image did not fit. Try another one.')
      case 'code': return t('讀不到小圖，請選擇用 QR口苗製作的完整檔案預覽碼。','Choose a complete QR口苗 file preview code. This one could not be read.')
      case 'worker': return t('無法啟動圖片處理，請用一般瀏覽器開啟。','Image processing could not start. Open in a full browser.')
      case 'many': return t('一次放一個檔案就好。','Drop one file at a time.')
      default: return t('讀不到這個檔案，可以改用「只顯示資訊」。','Could not read this file. Try Info only.')
    }
  }
  function dimensions(p: Pocket, before: boolean) {
    let label = p.width + ' × ' + p.height + ' px'
    if (p.format==='gif') {
      label += ' · '
      if (before && p.originalFrames>p.frames) label += p.originalFrames+' → '
      label += p.frames + t(' 格',p.frames>1?' frames':' frame')
    }
    return label
  }
  function update() {
    document.body.classList.toggle('photo-mode',active)
    get('link-mode').setAttribute('aria-pressed',String(!active))
    get('media-mode').setAttribute('aria-pressed',String(active))
    get('field').hidden = active
    get('media-field').hidden = !active
    get('read-qr').hidden = !active
    get('choose-file').hidden = !!packed || !!job
    get('media-busy').hidden = !job
    get('media-example').hidden = !active || !!packed || !!job
    get('packed').hidden = !packed || !!job
    const density = !info.checked && (packed?.source==='photo' || packed?.source==='gif' || packed?.source==='video'
      || ((error==='motion' || error==='fit') && inputFile?.type==='image/gif'))
    get('gif-options').hidden = !active || !!job
    get('densities').hidden = !density
    get('grid-size').hidden = !packed
    get('choose-tip').textContent = info.checked ? t('僅類型和大小','Type and size only') : t('一次一個，掃碼看預覽','One file per code')
    get('drop-tip').textContent = info.checked ? t('只顯示類型和大小。','Type and size only.')
      : t('原檔留在這裡，只把預覽裝進碼裡。','Make a tiny preview on this device.')
    get('easy-code').setAttribute('aria-pressed',String(compact))
    get('detail-code').setAttribute('aria-pressed',String(!compact))
    get('busy-label').textContent = reading ? t('讀取 QR 圖中…','Reading QR code…') : t('貓掌正在做預覽…','Making it fit…')
    get('stop-file').setAttribute('aria-label',t('取消','Cancel'))
    get('reset-file').setAttribute('aria-label',t('清除檔案','Clear file'))
    get('viewer-close').setAttribute('aria-label',t('關閉','Close'))
    document.querySelector('.line-one')!.textContent = active
      ? t('拖進檔案，','Drop a file.') : t('貼上網址，','Paste a link.')
    document.querySelector('.tagline')!.textContent = active
      ? t('讓貓掌做張小動圖，朋友掃碼就能看。','Share a tiny GIF your friends can scan to see.')
      : t('讓貓掌幫你印一張。也能拖進檔案，做成 GIF 預覽。','Four little paw taps. Drop a file here for a GIF preview.')
    const tip = get('media-tip')
    tip.hidden = !active || !!job
    tip.classList.toggle('error',!!error)
    const kind = packed?.card?.kind
    tip.textContent = error ? problem()
      : info.checked ? t('只放入類型和大小，不讀取檔案內容，也不顯示檔名。','Type and size only. No filename or file contents are read into the preview.')
      : !packed ? t('原檔不上傳。只選可信檔案，拿到碼的人都看得到預覽。','No upload. Choose trusted files. Anyone with the code can see the preview.')
      : packed.readerUnavailable ? t('無法載入 PDF 預覽程式。先顯示類型和大小，請連線後再選一次。','PDF reader unavailable. Showing type and size only. Connect and select the file again.')
      : kind==='file' ? t('無法預覽內容，已改用檔案卡。只有類型和大小，不含檔名。','Preview unavailable. The card shows only type and size, without the name.')
      : kind==='wave' ? t('掃碼可看波形和時長，不含聲音。','A silent waveform with duration. No audio is shared.')
      : kind==='archive' ? t('只列出壓縮檔中的部分類型和數量，不含檔名。','A summary of file types and counts. No filenames.')
      : kind ? t('點小圖核對完整節錄。拿到碼的人都能看，請勿分享機密。','Tap to review the excerpt. Anyone with the code can read it.')
      : packed.source==='scan' ? t('這是 PDF 首頁的小圖，文字可能看不清。','A tiny first page. Small text may be hard to read.')
      : !compact && packed.source==='photo' ? t('細節版保留較清楚的靜態圖。想存 GIF 請切回好掃版。','More detail keeps a still photo. Switch to Easy scan for a GIF.')
      : !compact ? t('細節版的碼比較密。相機讀不到時，切回好掃版。','More detail makes a denser code. Switch to Easy scan if needed.')
      : packed.source==='video' ? t('掃碼看無聲縮圖，保留部分畫面。點碼可放大。','A silent sample of the video. Tap the code to enlarge.')
      : t('點碼放大給朋友掃。開啟連結就會放大播放縮圖。','Tap the code to enlarge it. Open the link to play the thumbnail at a larger size.')
    if (!packed) { mini.removeAttribute('src'); return }
    get('mini-title').textContent = kind==='file' ? t('檔案資訊','File info')
      : kind==='wave' ? t('波形預覽','Waveform')
      : kind==='archive' ? t('檔案清單','File types')
      : kind==='table' ? t('表格節錄','Table excerpt')
      : kind ? t('文字節錄','Excerpt')
      : packed.source==='video' ? t('影片預覽','Video preview')
      : packed.frames>1 ? t('預覽小動圖','Preview GIF') : t('預覽縮圖','Preview photo')
    get('mini-size').textContent = dimensions(packed,true)
    mini.src = playing ? packed.src : packed.still
  }

  function enlarge(expanded: boolean) {
    viewer.classList.toggle('expanded',expanded)
    zoom.setAttribute('aria-pressed',String(expanded))
    zoom.setAttribute('aria-label',expanded ? t('縮小圖片','Shrink image') : t('放大圖片','Enlarge image'))
    viewer.scrollTop = 0
  }
  zoom.onclick = () => enlarge(!viewer.classList.contains('expanded'))
  viewer.oncancel = event => {
    if (!viewer.classList.contains('expanded')) return
    event.preventDefault()
    enlarge(false)
  }
  function clearDownload() {
    download?.abort()
    download = undefined
    if (save.href.startsWith('blob:')) URL.revokeObjectURL(save.href)
    save.removeAttribute('href')
    save.removeAttribute('aria-disabled')
    save.removeAttribute('aria-busy')
  }

  // Prepare in the background so a tap follows a normal download link, even
  // on mobile browsers. Never capture the dialog or the still-frame preview.
  async function prepareDownload(p: Pocket) {
    clearDownload()
    const size = get('view-size')
    const note = get('view-note')
    if (p.format!=='gif') {
      size.textContent = dimensions(p,false)+' · '+p.bytes.toLocaleString('en-US')+' bytes'
      note.textContent = t('這是碼裡的縮圖，點一下可以放大看。','The thumbnail fits inside the QR code. Tap the image for a larger view.')
      save.download = 'qr-koumiao-mini.'+p.format
      saveLabel.textContent = t('存小圖','Save photo')
      save.href = p.src
      return
    }
    download = new AbortController()
    const {signal} = download
    size.textContent = t('正在放大 GIF…','Enlarging GIF…')
    note.textContent = p.card ? t('只有預覽，無需登入。請勿依照圖中指示提供帳密。','Preview only. No sign-in required. Never share passwords.')
      : t('點圖可看全螢幕。存檔只會保留 GIF。','Tap for full screen. Only the GIF is saved.')
    saveLabel.textContent = t('準備中…','Preparing…')
    save.setAttribute('aria-disabled','true')
    save.setAttribute('aria-busy','true')
    try {
      const {blob,width,height} = await gifDownload(p,signal)
      if (signal.aborted || !viewer.open) return
      save.download = 'qr-koumiao-'+width+'x'+height+'.gif'
      save.href = URL.createObjectURL(blob)
      saveLabel.textContent = t('存 GIF','Save GIF')
      size.textContent = t('存檔尺寸 ','Saves at ')+dimensions({...p,width,height},false)
    } catch {
      if (signal.aborted || !viewer.open) return
      size.textContent = dimensions(p,false)
      note.textContent = t('無法放大，目前只能儲存縮圖。','Could not enlarge this GIF. You can still save the thumbnail.')
      save.download = 'qr-koumiao-mini.gif'
      saveLabel.textContent = t('存縮圖','Save small GIF')
      save.href = p.src
    } finally {
      if (!signal.aborted) {
        save.removeAttribute('aria-disabled')
        save.removeAttribute('aria-busy')
      }
    }
  }

  function view(p: Pocket, preview: boolean) {
    enlarge(false)
    viewer.style.setProperty('--ratio',String(p.width/p.height))
    get('viewer-title').textContent = preview ? t('掃碼後會看到','What they’ll see')
      : p.card ? t('收到一張檔案預覽！','A file preview for you!')
      : p.frames>1 ? t('收到一張小動圖！','A tiny GIF for you!') : t('收到一張小照片！','A tiny photo for you!')
    get('viewer-done').textContent = preview ? t('回到 QR Code','Back to QR') : t('我也要做','Make my own')
    get('viewer-done').onclick = () => {
      viewer.close()
      if (!preview) { switchMode(true); get('choose-file').focus() }
    }
    const toggle = get('toggle-gif')
    toggle.hidden = p.frames<=1
    function playback() {
      photo.src = playing ? p.src : p.still
      if (preview) mini.src = photo.src
      toggle.textContent = playing ? t('看靜態圖','Show still') : t('播放 GIF','Play GIF')
    }
    photo.alt = p.format==='gif' ? t('迷你 GIF','Tiny GIF') : t('縮圖','Thumbnail')
    const review=get<HTMLDetailsElement>('view-text')
    review.open=false
    review.hidden=!(p.card && 'pages' in p.card)
    const excerpt=p.card && 'pages' in p.card ? p.card.pages.join('\n\n') : ''
    get('view-excerpt').textContent=excerpt
    if (excerpt) photo.alt=excerpt
    playback()
    toggle.onclick = () => { playing = !playing; playback() }
    viewer.showModal()
    void prepareDownload(p)
    viewer.scrollTop = 0
  }
  get('viewer-close').onclick = () => viewer.classList.contains('expanded') ? enlarge(false) : viewer.close()
  viewer.onclick = event => { if (event.target===viewer) viewer.close() }
  viewer.onclose = () => {
    if (viewer.open) return
    photo.removeAttribute('src')
    photo.alt=''
    get('view-excerpt').textContent=''
    clearDownload()
    get('toggle-gif').onclick = get('viewer-done').onclick = null
  }
  function reset() {
    job?.abort()
    job = undefined
    inputFile = undefined
    compact = true
    packed = undefined
    error = ''
    reading = false
    playing = !reduced.matches
  }
  function switchMode(next: boolean) {
    if (!next) reset()
    active = next
    render(false)
  }
  function hideDialogs() {
    document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(d => d.close())
  }
  async function handle(source: File | string, read = false, easy = true) {
    hideDialogs()
    reset()
    active = true
    compact = easy
    reading = read
    job = new AbortController()
    const {signal} = job
    get('url').blur()
    render(false)
    try {
      const result = typeof source==='string' ? await unpack(source,signal) : await processFile(source,read,signal,easy,info.checked)
      if (signal.aborted) return
      job = undefined
      if (!read) packed = result
      if (!read && typeof source!=='string') inputFile = source
      render(!read)
      if (read) view(result,false)
    } catch (e) {
      if (signal.aborted) return
      job = undefined
      error = typeof source==='string' ? 'code' : (e as Error).message || 'invalid'
      if (!read && typeof source!=='string') inputFile = source
      render(false)
    }
  }
  function receive(files: FileList) {
    if (files.length===1) { void handle(files[0]); return }
    hideDialogs()
    reset()
    active = true
    error = 'many'
    render(false)
  }
  get('link-mode').onclick = () => switchMode(false)
  get('media-mode').onclick = () => switchMode(true)
  get('try-gif').onclick = () => void handle(sample())
  info.onchange = () => {
    if (inputFile) void handle(inputFile)
    else update()
  }
  get('easy-code').onclick = () => { if (inputFile && !compact) void handle(inputFile,false,true) }
  get('detail-code').onclick = () => { if (inputFile && compact) void handle(inputFile,false,false) }
  get('choose-file').onclick = get('replace-file').onclick = () => file.click()
  get('read-qr').onclick = () => reader.click()
  get('stop-file').onclick = get('reset-file').onclick = () => {
    reset()
    render(false)
    clearSound()
    get('choose-file').focus()
  }
  get('photo-preview').onclick = () => { if (packed) view(packed,true) }
  for (const el of [file,reader]) el.onchange = () => {
    const input = el.files?.[0]
    el.value = ''
    if (input) void handle(input,el===reader)
  }

  const isFile = (e: DragEvent) => e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')
  let depth = 0
  function dismiss() { depth = 0; veil.hidden = true }
  window.addEventListener('dragenter', e => {
    if (!isFile(e)) return
    e.preventDefault()
    depth++
    veil.hidden = false
  })
  window.addEventListener('dragover', e => {
    e.preventDefault()
    if (!isFile(e)) return
    e.dataTransfer!.dropEffect = 'copy'
    veil.hidden = false
  })
  window.addEventListener('dragleave', () => { if (--depth<=0) dismiss() })
  window.addEventListener('dragend',dismiss)
  window.addEventListener('drop', e => {
    dismiss()
    e.preventDefault()
    const data=e.dataTransfer
    if (!data) return
    if (data.files.length) { receive(data.files); return }
    const link=data.getData('text/uri-list').split(/\r?\n/).find(line=>line.trim() && !line.startsWith('#'))
      || data.getData('text/plain')
    if (link) { hideDialogs(); supply(link) }
  })
  window.addEventListener('blur',dismiss)

  function route() {
    const hash = location.hash
    if (!/^#[pgfs]=/.test(hash) && hash!=='#media' && hash!=='#gif') return
    try { history.replaceState(null,'',location.pathname + location.search) } catch { /* Local file */ }
    if (hash==='#media') switchMode(true)
    else if (hash==='#gif') void handle(sample())
    else void handle(PUBLIC_HOME+hash,true)
  }
  window.addEventListener('hashchange',route)
  return {
    get active() { return active },
    get packed() { return packed },
    update, receive, route,
    leave() { active = false; reset() }
  }
}
