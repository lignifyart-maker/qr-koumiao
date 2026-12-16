import { build } from 'esbuild'
import { Resvg } from '@resvg/resvg-js'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { sampleGif } from './pocket-demo.mjs'

const repo = process.env.GITHUB_REPOSITORY || 'lignifyart-maker/qr-koumiao'
if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw Error('Invalid GITHUB_REPOSITORY')
const [user,project] = repo.split('/')
const home = 'https://' + user.toLowerCase() + '.github.io/' + (project.endsWith('.github.io')?'':project+'/')
const text = path => readFileSync(path,'utf8').replaceAll('\r\n','\n').trim()
const files = new Map()
const put = (file,contents) => files.set(file,contents)
for (const dir of ['dist','release']) mkdirSync(dir,{recursive:true})

const settings = {
  platform:'browser', format:'iife', bundle:true, minify:true,
  write:false, target:['es2020','safari15'], legalComments:'none'
}
const worker = await build({...settings,entryPoints:['src/media-worker.ts']})
const bundle = await build({
  ...settings, entryPoints: ['src/app.ts'],
  define: {
    PUBLIC_HOME: JSON.stringify(home),
    MEDIA_WORKER: JSON.stringify(worker.outputFiles[0].text),
    SAMPLE_GIF: JSON.stringify(Buffer.from(sampleGif()).toString('base64'))
  }
})
const js = bundle.outputFiles[0].text
const css = ['style','layout','media'].map(file=>text('src/'+file+'.css')).join('\n')
put('app.js', js)
put('app.css', css)
for (const name of ['fredoka-500','fredoka-600','fredoka-675','round-tc','round-tc-black']) {
  put(name+'.woff2',readFileSync('assets/'+name+'.woff2'))
}

const icon = text('assets/icon.svg')
put('icon.svg', icon)
for (const size of [180,192,512]) {
  const image = new Resvg(icon,{fitTo:{mode:'width',value:size}}).render().asPng()
  put(size===180?'apple-touch-icon.png':'icon-'+size+'.png',image)
}
put('manifest.webmanifest',JSON.stringify({
  name:'QR口苗', short_name:'QR口苗', id:'./', scope:'./', start_url:'./',
  display:'standalone', theme_color:'#fff9ed', background_color:'#fff9ed',
  description:'Paste a link or drop a photo or animated GIF to make a QR code on your device.',
  icons:[192,512].map(n=>({src:'./icon-'+n+'.png',sizes:n+'x'+n,type:'image/png'}))
},null,2))
let html=text('src/index.html')
for(const fragment of ['icons','kitten','paper','paws','sample','logo']){
  const svg = fragment==='logo'
    ? icon.replace(/<rect [^>]*\/>/,'').replace('<svg ','<svg aria-hidden="true" ')
    : text('src/'+fragment+'.svg')
  html=html.replace('<!-- '+fragment+' -->',()=>svg)
}
html=html.replaceAll('__REPO__','https://github.com/'+repo).replaceAll('__HOME__',home)
  .replace(/<i-icon name="([\w-]+)"><\/i-icon>/g,(_,name)=>'<svg class="ic" aria-hidden="true"><use href="#i-'+name+'"/></svg>')
put('index.html',html)

const licenses = [
  ['QR口苗', 'LICENSE'],
  ['node-qrcode', 'node_modules/qrcode/license'],
  ['dijkstrajs', 'node_modules/dijkstrajs/LICENSE.md'],
  ['gifenc', 'node_modules/gifenc/LICENSE.md'],
  ['jsQR', 'node_modules/jsqr/LICENSE'],
  ['omggif', 'node_modules/omggif/omggif.js'],
  ['Fredoka', 'node_modules/@fontsource-variable/fredoka/LICENSE'],
  ['Chiron GoRound TC (character subset)', 'assets/Chiron-OFL.txt']
].map(([name,path])=>name+'\n\n'+(name==='omggif'
  ? text(path).split('// omggif is')[0].replace(/^\/\/ ?/gm,'').trim()
  : text(path))).join('\n\n-----\n\n')
put('licenses.txt',licenses)

const asData = (name,mime) => 'data:'+mime+';base64,'+Buffer.from(files.get(name)).toString('base64')
const inlineCSS=css.replace(/url\("\.\/(.*?\.woff2)"\)/g,(_,file)=>'url("'+asData(file,'font/woff2')+'")')
const standalone = html
  .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]+>/g,'')
  .replace('./icon.svg',()=>asData('icon.svg','image/svg+xml'))
  .replace('<link rel="stylesheet" href="./app.css">',()=>'<style>'+inlineCSS+'</style>')
  .replace('<script src="./app.js" defer></script>','')
  .replace('</body>',()=>'<template id="licenses">'+licenses.replaceAll('&','&amp;').replaceAll('<','&lt;')+
    '</template><script>'+js.replace(/<\/script/gi,'<\\/script')+'</script></body>')
writeFileSync('release/qr-koumiao.html',standalone)
const template = text('src/sw.js')
const hash = createHash('sha256').update(template)
const paths = [...files.keys()].filter(k=>k!=='licenses.txt')
for (const file of paths) hash.update(file).update(files.get(file))
const version = hash.digest('hex').slice(0,16)
put('sw.js',template.replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(paths)))
// Older installed versions may serve an app.js without the compact decoder.
// This new path can open any #g= payload on that very first scan. Updated
// service workers reuse the cached index for it without caching a second app.
put('v.html',html.replace('<script src="./app.js" defer></script>','')
  .replace('<link rel="stylesheet" href="./app.css">',()=>'<style>'+css+'</style>')
  .replace('</body>',()=>'<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script></body>'))
put('.nojekyll','')
if (existsSync('media/preview.png')) put('preview.png',readFileSync('media/preview.png'))
for(const [file,data] of files) writeFileSync('dist/'+file,data)
const size=paths.reduce((n,k)=>n+Buffer.byteLength(files.get(k)),0)
console.log('QR口苗 '+version+' · '+Math.ceil(size/1024)+' KiB precache · '+home)
