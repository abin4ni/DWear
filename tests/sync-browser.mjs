import { build } from 'vite'
import { resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { chromium } from 'playwright-core'

export const base='http://127.0.0.1:4212/DWear/'
export async function assets(instrument=false){
  const result=await build({mode:'sync-test',logLevel:'silent',build:{write:false},plugins:instrument?[{
    name:'offline-sync-probe', enforce:'pre',
    transform(code,id){
      if(!id.endsWith('/src/main.tsx'))return
      return code+`
        import { queue } from './sync/queue'
        import * as library from './data/storage'
        import * as history from './data/history'
        import { defaults, ids } from './data/wardrobe'
        import { snapshot, savePreference } from './sync/db'
        import { owner } from './auth/session'
        import { syncNow, status } from './sync/controller'
        import * as backup from './data/backup'
        import { verifyPhoto } from './sync/codec'
        import * as migration from './sync/migrate'
        import * as resolution from './sync/resolve'
        window.probe={queue,migration,resolution,library,history,defaults,ids,snapshot,savePreference,owner,syncNow,status,backup,verifyPhoto}
      `
    }
  }]:[]})
  return new Map(result.output.map(f=>[f.fileName,f.code??f.source]))
}

export async function install(ctx,files,trial,handle){
  if(trial)await ctx.addInitScript(info=>{if(location.search!=='?guest')window.__dwearTrial=info},trial)
  await ctx.route('**/*',async route=>{
    const req=route.request(), u=new URL(req.url())
    try{
      if(u.origin!==new URL(base).origin)return await route.abort()
      if(u.pathname.startsWith('/__sync/')){
        if(req.frame().url().includes('?guest')||!trial||!req.frame().url().startsWith(base)||Date.now()>=trial.expires)return await route.fulfill({status:401})
        return await route.fulfill(await handle(req,u.pathname.slice(7),u.searchParams))
      }
      if(!u.href.startsWith(base))return await route.abort()
      const path=u.pathname.slice(7)||'index.html'
      if(files.has(path))return await route.fulfill({contentType:path.endsWith('html')?'text/html':path.endsWith('css')?'text/css':'text/javascript',body:files.get(path)})
      if(/^(demo|brand)\/[a-z]+\.(png|webp)$/.test(path))return await route.fulfill({path:resolve('public',path)})
      await route.abort()
    }catch{await route.abort().catch(()=>{})}
  })
}

// In headed tests only the Node process has the temporary credential. Do not
// proxy arbitrary URLs, redirects, SQL, auth or requests from other origins.
export function bridge(config,owner,token,request=fetch){
  return async(req,path,q)=>{
    const table=/^\/rest\/v1\/dwear_(images|garments|favorites|preferences|journal)$/.test(path)
    const method=req.method()
    const headers={apikey:config.DWEAR_TEST_PUBLISHABLE_KEY,Authorization:'Bearer '+token}
    if(table){
      if(!['GET','POST','PATCH'].includes(method))throw Error()
      if(method==='POST'?req.postDataJSON().owner_id!==owner:q.get('owner_id')!=='eq.'+owner)throw Error()
      if(method==='PATCH'&&(!q.get('version')?.startsWith('eq.')||!q.get('record_key')?.startsWith('eq.')))throw Error()
      headers['Content-Type']='application/json'
      headers.Prefer='return=representation'
    }else{
      const prefix='/storage/v1/object/'+(method==='GET'?'authenticated/':'')+'dwear-private/'+owner+'/sha256/'
      if(!['GET','POST'].includes(method)||!path.startsWith(prefix)||!/^[0-9a-f]{64}$/.test(path.slice(prefix.length))||q.size)throw Error()
      if(method==='POST'){headers['Content-Type']=req.headers()['content-type'];headers['x-upsert']='false'}
    }
    const res=await request(config.DWEAR_TEST_URL+path+(q.size?'?'+q:''),{
      method,headers,body:req.postDataBuffer()??undefined,redirect:'error',signal:AbortSignal.timeout(table?15000:90000)
    })
    if(!res.ok){
      const duplicate=!table&&method==='POST'&&res.status===400&&String((await res.json()).statusCode)==='409'
      return {status:duplicate?409:res.status,json:{}}
    }
    return {status:res.status,contentType:res.headers.get('content-type')||'application/octet-stream',body:Buffer.from(await res.arrayBuffer())}
  }
}
export async function syncPreview(config){
  const files=await assets()
  const browser=await chromium.launch({channel:'chrome',headless:false})
  try{
    for(const [which,label] of [['A','Test A · Device 1'],['A','Test A · Device 2'],['B','Test B']]){
      const token=config['DWEAR_TEST_'+which]
      const {sub:owner,exp}=JSON.parse(Buffer.from(token.split('.')[1],'base64url'))
      const trial={owner,expires:exp*1000,run:randomUUID(),label}
      const ctx=await browser.newContext({serviceWorkers:'block',acceptDownloads:false})
      await install(ctx,files,trial,bridge(config,owner,token))
      const page=await ctx.newPage()
      await page.goto(base)
      await page.getByRole('button',{name:'Menu',exact:true}).click()
    }
    console.log('DWear-Test only. Three temporary windows. Use synthetic images. Close all windows or press Ctrl+C to end.')
    await new Promise(resolve=>{
      for(const ctx of browser.contexts())ctx.on('page',watch)
      function watch(p){p.on('close',()=>{if(browser.contexts().every(c=>!c.pages().length))resolve()})}
      browser.contexts().forEach(c=>c.pages().forEach(watch))
      browser.once('disconnected',resolve)
      process.once('SIGINT',resolve)
    })
  }finally{await browser.close()}
}
