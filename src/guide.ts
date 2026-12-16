export function setupGuide(t: (zh:string,english:string) => string, publicHome:string) {
  const el = (id:string) => document.getElementById(id)!
  const dialog = el('dialog') as HTMLDialogElement
  const tabs = dialog.querySelectorAll<HTMLButtonElement>('[data-os]')
  const local = location.protocol === 'file:'
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const os = ios ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'desktop'
  let ready = local
  let privacy = false
  type InstallOffer = Event & {prompt:()=>Promise<unknown>}
  let offer: InstallOffer | null = null
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    offer = event as InstallOffer
    el('install').hidden = false
  })
  window.addEventListener('appinstalled', () => {
    offer = null
    el('install').hidden = true
  })
  el('install').onclick = async () => {
    const prompt = offer
    offer = null
    el('install').hidden = true
    try { await prompt?.prompt() } catch { /* Manual directions remain available. */ }
  }

  function select(tab:string) {
    tabs.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.os === tab)))
    dialog.querySelectorAll<HTMLElement>('[data-for]').forEach(p => p.hidden = p.dataset.for !== tab)
  }
  function translate() {
    el('dialog-title').textContent = privacy ? t('網址和圖片怎麼處理？','How your data is handled') : t('把 QR口苗帶回家','Keep QR口苗 close')
    el('install-note').textContent = local
      ? t('你正在使用單檔版。安裝到手機主畫面時，請先用瀏覽器開啟線上版。','For Home Screen installation, open the online version first.') : ''
    el('offline-status').textContent = !ready
      ? t('離線快取還沒就緒，請保持連線再試一次。','The offline cache is not ready. Please reconnect and try again.')
      : local ? t('單檔版已可離線製作 QR Code 和預覽 PDF。','The standalone file can create codes and preview PDFs offline.')
      : t('這台裝置已可離線製作 QR Code。首次預覽 PDF 時請先連線，讓瀏覽器快取預覽程式。','Ready to create codes offline. Open your first PDF while online so the browser can cache the PDF reader.')
  }
  function show(info:boolean) {
    privacy = info
    translate()
    select(os)
    el('shortcuts').hidden = privacy
    el('privacy').hidden = !privacy
    dialog.showModal()
    dialog.scrollTop = 0
  }
  tabs.forEach(b => b.onclick = () => select(b.dataset.os!))
  el('guide').onclick = () => show(false)
  el('about').onclick = () => show(true)
  el('close').onclick = () => dialog.close()
  dialog.onclick = event => { if (event.target === dialog) dialog.close() }
  const link = el('bookmarklet') as HTMLAnchorElement
  const home = local ? publicHome : new URL('./', location.href).href
  link.href = 'javascript:void(/^https?:$/.test(location.protocol)&&window.open('+
    JSON.stringify(home+'#url=')+'+encodeURIComponent(location.href),"_blank","noopener,noreferrer"))'
  link.onclick = e => {
    e.preventDefault()
    el('install-note').textContent = t('請把按鈕拖到書籤列。Chrome 可按 Ctrl / ⌘ + Shift + B 顯示書籤列。','Drag the button to your bookmarks bar. Press Ctrl / ⌘ + Shift + B to show the bar in Chrome.')
  }
  if (!local && 'serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
      .then(() => navigator.serviceWorker.ready)
      .then(reg => { if (reg.scope === home) { ready = true; translate() } })
      .catch(() => { /* Storage can be disabled without breaking online use. */ })
  }
  return { translate }
}
