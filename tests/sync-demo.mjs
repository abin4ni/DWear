// An in-memory local substitute only. No outward requests or credential endpoint.
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { assets } from './sync-browser.mjs'
import { mockCloud } from './sync-mock.mjs'

const port=Number(process.env.DWEAR_PREVIEW_PORT??4213)
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid local port')
const base='http://127.0.0.1:'+port+'/DWear/'
const origin=new URL(base)
const files=await assets()
const trial={owner:randomUUID(),run:randomUUID(),label:'Local mock',expires:Date.now()+86400000}
const route=mockCloud().route(trial.owner)
const types={js:'text/javascript',css:'text/css',html:'text/html',webp:'image/webp',png:'image/png'}
export const server=createServer(async(req,res)=>{
  function send(status,body='',type='text/plain'){
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; frame-ancestors 'none'"})
    res.end(body)
  }
  try{
    const u=new URL(req.url,origin)
    if(req.headers.host!==origin.host||u.origin!==origin.origin||req.headers['sec-fetch-site']==='cross-site')return send(403)
    if(u.pathname.startsWith('/__sync/')){
      if(req.method!=='GET'&&req.headers.origin!==origin.origin)return send(403)
      if(Date.now()>=trial.expires)return send(401)
      let size=0
      const chunks=[]
      for await(const part of req){
        if((size+=part.length)>25*1024*1024)return send(413)
        chunks.push(part)
      }
      const body=Buffer.concat(chunks)
      const result=await route({method:()=>req.method,headers:()=>req.headers,postDataJSON:()=>JSON.parse(body),postDataBuffer:()=>body},u.pathname.slice(7),u.searchParams)
      return send(result.status??200,result.body??JSON.stringify(result.json),result.contentType??'application/json')
    }
    if(!u.href.startsWith(base)||req.method!=='GET')return send(404)
    const path=u.pathname.slice(7)||'index.html'
    let data=files.get(path)
    if(path==='index.html')data=data.replace('<head>','<head><script>if(location.search!=="?guest")window.__dwearTrial='+JSON.stringify(trial)+'</script>')
    if(/^(demo|brand)\/[a-z]+\.(png|webp)$/.test(path))data=await readFile('public/'+path)
    if(!data)return send(404)
    send(200,data,types[path.split('.').at(-1)])
  }catch{send(400)}
})
server.listen(Number(origin.port),origin.hostname,()=>console.log('Local mock only. Synthetic images only. '+base))
