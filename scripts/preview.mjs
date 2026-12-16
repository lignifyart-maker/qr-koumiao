// Regenerate the social preview from the app's own vector art and local fonts.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { listenAt, stopServing } from './serve.mjs'

const server = await listenAt(0)
const browser = await chromium.launch()
try {
  const page = await browser.newPage({viewport:{width:1280,height:640},locale:'zh-TW'})
  await page.goto('http://127.0.0.1:'+server.address().port+'/qr-koumiao/')
  await page.evaluate(()=>{
    document.getElementById('demo').click()
    const art = document.getElementById('art')
    for(const a of art.getAnimations({subtree:true})) {
      a.pause()
      a.currentTime = 230
    }
    document.querySelector('.composer').innerHTML =
      '<div class="badge"><svg class="ic"><use href="#i-paw"/></svg> 貼上網址，拍出 QR Code</div>' +
      '<h1>QR<em lang="zh-Hant">口苗<svg viewBox="0 0 268 20" class="ink"><path d="M5 14Q111-1 262 8Q134 3 36 16" stroke="#ffbd66" fill="none" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"/></svg></em></h1>' +
      '<p>Paste a link. Get a QR code.</p>' +
      '<div class="details"><svg class="ic"><use href="#i-shield"/></svg> Free &nbsp;·&nbsp; Private &nbsp;·&nbsp; Works offline</div>'
    return document.fonts.ready
  })
  await page.addStyleTag({content:
    'header,footer{display:none} .shell{width:86%}main{gap:30px;grid-template-columns:1.22fr 1fr;padding:0}' +
    '.art{width:100%}.badge{display:flex;align-items:center;gap:12px;font-size:26px;color:#914422;font-weight:700}' +
    '.badge svg{color:#f58545;width:38px;height:38px;transform:rotate(-6deg)}' +
    'h1{font-family:Fredoka,RoundTC,sans-serif;font-weight:675;font-size:138px;line-height:1.12;letter-spacing:-.04em;margin-top:14px;white-space:nowrap;display:flex;align-items:center}' +
    'h1 em{margin-left:.13em;letter-spacing:.035em;font-size:.86em;font-weight:900}.ink{bottom:-17px}.composer p{font-size:41px;font-weight:600;letter-spacing:-.01em;margin-top:38px}' +
    '.details{margin-top:18px;display:flex;gap:10px;align-items:center;font-size:24px;color:#825a48;font-weight:500}' +
    '.cat-eyes{visibility:hidden}.happy-eyes{opacity:1}'})
  await page.evaluate(()=>document.fonts.ready)
  await mkdir('media',{recursive:true})
  await page.screenshot({path:'media/preview.png'})
} finally {
  await browser.close()
  await stopServing(server)
}
