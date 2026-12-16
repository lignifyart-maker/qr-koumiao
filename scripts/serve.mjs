// Local, loopback-only preview. Serving a subpath catches GitHub Pages path regressions.
import { createServer } from 'node:http'
import { extname, resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
const port = Number(process.env.PORT || 4173)
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml',
  '.woff2':'font/woff2','.webmanifest':'application/manifest+json','.txt':'text/plain; charset=utf-8'}
async function respond(req,res) {
  const path = new URL(req.url,'http://localhost').pathname
  if (path==='/' || path==='/qr-koumiao') {
    res.writeHead(302,{Location:'/qr-koumiao/'}); res.end(); return
  }
  const file = path === '/qr-koumiao/' ? 'index.html' : path.replace(/^\/qr-koumiao\//,'')
  const type=mime[extname(file)]
  if (!/^[\w.-]+$/.test(file) || !type) { res.writeHead(404).end(); return }
  try {
    const data=await readFile(resolve('dist',file))
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'})
    res.end(data)
  } catch { res.writeHead(404).end() }
}
export function listenAt(portNumber) {
  return new Promise((resolve,reject)=>{
    const server=createServer(respond)
    server.once('error',reject)
    server.listen(portNumber,'127.0.0.1',()=>resolve(server))
  })
}
export function stopServing(server) {
  return new Promise(resolve=>{
    server.close(resolve)
    server.closeAllConnections()
  })
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await listenAt(port)
  console.log('http://127.0.0.1:'+port+'/qr-koumiao/')
}
