// Bundled release candidate. Block all external requests; use synthetic in-memory responses only.
import {chromium} from 'playwright-core'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {build} from 'vite'
import {mockCloud} from './sync-mock.mjs'
import {readCloudflareHeaders} from './cloudflare-headers.mjs'
const site='https://dwear.pages.dev',service='https://maowwyeuvzlavceyofwv.supabase.co'
const staticHeaders=readCloudflareHeaders(service)
// Never leave a sync-enabled deployment artifact in dist. Only use fixture credentials.
process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_mock_only'
process.env.DWEAR_CLOUD_SYNC='enabled'
const {output}=await build({base:'/',logLevel:'silent',build:{write:false}})
const files=new Map(output.map(f=>['/'+f.fileName,f.code??f.source]))
const js=output.filter(f=>f.type==='chunk').map(f=>f.code).join('')
assert(js.includes('sb_publishable_mock_only'))
for(const needle of ['__dwearTrial','/__sync','--sync-preview','dwear-test-a','window.probe'])assert(!js.includes(needle))
assert(js.includes('dwear-private'))
const browser=await chromium.launch({channel:'chrome'})
const cloud=mockCloud(),id=randomUUID()
const out='../DWear.local/ProjectArchive/DWear/V0.5.0-C.3/Screenshots/'
let errors=0
const pass=s=>console.log('PASS MOCK',s)
async function device(label,width,height,account=id,origin=site){
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width,height},hasTouch:width<1400,isMobile:width<1400})
 const p=await ctx.newPage()
 const user={id:account,role:'authenticated',user_metadata:{full_name:'Sample account'}}
 const token=randomUUID()
 const key='dwear.auth.'+new URL(service).hostname
 const session={access_token:token,refresh_token:randomUUID(),expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user}
 p.setDefaultTimeout(10000)
 p.on('pageerror',()=>errors++)
 p.on('console',m=>{if(m.type()==='error')errors++})
 p.on('response',r=>{if(r.status()>=400)errors++})
 await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url())
  try{
   if(u.origin===origin){
    assert(/^\/(index.html|(brand|demo|assets)\/[\w.-]+)?$/.test(u.pathname))
    const path=u.pathname==='/'?'/index.html':u.pathname
    if(files.has(path)){
      const contentType=path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html'
      return await route.fulfill({body:files.get(path),contentType,headers:staticHeaders})
    }
    assert(/^\/(brand|demo)\//.test(path))
    return await route.fulfill({path:'public'+path,headers:staticHeaders})
   }
   assert.equal(u.origin,service)
   const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,OPTIONS,PATCH','access-control-allow-headers':req.headers()['access-control-request-headers']||'*'}
   if(req.method()==='OPTIONS')return await route.fulfill({headers,status:204})
   assert(req.headers().authorization==='Bearer '+token && req.headers().apikey==='sb_publishable_mock_only')
   if(u.pathname==='/auth/v1/user')return await route.fulfill({headers,json:user})
   assert(origin===site&&account===id)
   const result=await cloud.route(account)(req,u.pathname,u.searchParams)
   await route.fulfill({...result,headers})
  }catch{errors++;await route.abort().catch(()=>{})}
 })
 await p.goto(origin+'/#/wardrobe')
 await p.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[key,session])
 await p.reload()
 const btn=name=>p.getByRole('button',{name,exact:true})
 const click=name=>btn(name).click()
 const settings=async()=>{await click('Menu');await p.getByText('Sample account',{exact:false}).first().waitFor();await click('Data & Storage')}
 const shot=async name=>{
  await p.waitForTimeout(400)
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth+1)))
  await p.screenshot({path:out+label+'-'+name+'.png'})
 }
 const toggle=async name=>{
  assert(await btn(name).isDisabled())
  await p.getByRole('checkbox').check()
  await Promise.all([p.waitForEvent('load'),click(name)])
 }
 const add=async name=>{
   await click('Add clothing')
   await p.getByLabel('Photo library',{exact:true}).setInputFiles('public/demo/poplin.webp')
   await p.getByRole('img',{name:'Processed photo'}).waitFor()
   await click('Next')
   await p.getByLabel('Name',{exact:true}).fill(name)
   await click('Save to wardrobe')
   await btn(name).first().waitFor()
 }
 const loginAgain=async()=>{
   await p.evaluate(k=>localStorage.removeItem(k),key)
   await p.reload()
   await click('Menu')
   await btn('Sign in').waitFor()
   await p.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[key,session])
   await p.reload()
 }
 return {ctx,p,btn,click,settings,shot,toggle,add,loginAgain}
}
async function live(){
 cloud.liveClock=true
 cloud.delay=60
 const open=async label=>{
   const d=label==='A'?await device(label,1440,900):await device(label,390,844)
   await d.settings()
   await d.toggle('Enable Cloud Sync')
   await d.settings()
   await d.p.getByText(/All changes synced/).first().waitFor()
   await d.click('Close')
   return d
 }
 const a=await open('A'),b=await open('B')
 const row=()=>[...cloud.rows.entries()].find(([k])=>k.includes('/garments/'))?.[1]
 const measure=async (name,version,visible)=>{
   const deadline=Date.now()+8000
   while(row()?.version!==version&&Date.now()<deadline)await new Promise(r=>setTimeout(r,10))
   assert.equal(row()?.version,version)
   const start=Date.now()
   await visible()
   const ms=Date.now()-start
   assert(ms<5000)
   console.log('PASS MOCK',name,ms,'ms from garment commit')
 }
 const photo=(d,name)=>d.p.waitForFunction(n=>{
   const img=document.querySelector('button[aria-pressed=true][aria-label="'+n+'"] img')
   return img?.naturalWidth>0&&img.src.startsWith('blob:')
 },name,{timeout:6000})
 await a.add('Cotton')
 await measure('create + decoded image',1,()=>photo(b,'Cotton'))
 const downloads=cloud.downloads
 await b.click('Edit clothing')
 await b.p.getByLabel('Name',{exact:true}).fill('Linen')
 await b.click('Save changes')
 await measure('reverse edit',2,()=>photo(a,'Linen'))
 assert.equal(cloud.downloads,downloads)
 await a.click('Edit clothing')
 await a.click('Delete piece')
 await a.click('Delete')
 await measure('online deletion',3,()=>b.btn('Linen').first().waitFor({state:'detached',timeout:4500}))
 await b.p.evaluate(()=>{
   window.visible=false
   Object.defineProperty(document,'visibilityState',{get:()=>window.visible?'visible':'hidden'})
   document.dispatchEvent(new Event('visibilitychange'))
 })
 const latest=()=>[...cloud.rows.entries()].find(([k,v])=>k.includes('/garments/')&&!v.deleted_at)?.[1]
 const committed=async version=>{
   const limit=Date.now()+7000
   while(latest()?.version!==version&&Date.now()<limit)await new Promise(r=>setTimeout(r,20))
   assert.equal(latest()?.version,version)
 }
 await a.add('New shirt')
 await committed(1)
 const resumed=Date.now()
 await b.p.evaluate(()=>{window.visible=true;document.dispatchEvent(new Event('visibilitychange'))})
 await photo(b,'New shirt')
 assert(Date.now()-resumed<5000)
 console.log('PASS MOCK foreground',Date.now()-resumed,'ms')
 await b.ctx.setOffline(true)
 await a.click('Edit clothing')
 await a.p.getByLabel('Name',{exact:true}).fill('Final shirt')
 await a.click('Save changes')
 await committed(2)
 const start=Date.now()
 await b.ctx.setOffline(false)
 await photo(b,'Final shirt')
 assert(Date.now()-start<5000)
 console.log('PASS MOCK reconnect',Date.now()-start,'ms')
 const other=await device('other',390,844,randomUUID())
 await other.settings()
 assert(await other.btn('Enable Cloud Sync').isDisabled())
 await other.ctx.close()
 for(const d of [a,b]){
   await d.settings()
   await d.p.getByText(/All changes synced/).first().waitFor()
 }
 const pages=cloud.pages,images=cloud.downloads
 await a.p.waitForTimeout(3200)
 assert.equal(cloud.pages,pages)
 assert.equal(cloud.downloads,images)
 assert.equal(errors+cloud.faults.length,0)
 pass('Account isolation, queues settled, no idle manifest or image downloads')
}
try{
 if(process.argv.includes('--live'))await live()
 else {
 const a=await device('desktop',1440,900)
 await a.settings()
 await a.shot('consent')
 assert.equal(cloud.requests,0)
 pass('No transfer before consent')
 await a.toggle('Enable Cloud Sync')
 await a.settings()
 await a.p.getByText(/All changes synced/).first().waitFor()
 assert(cloud.pages>=5)
 await a.shot('synced')
 pass('Approved host, five authenticated manifests and empty account pull')
 await Promise.all([a.p.waitForEvent('load'),a.click('Pause sync')])
 const before=cloud.requests
 await a.add('Sample cotton shirt')
 await a.settings()
 await a.shot('paused')
 assert.equal(cloud.requests,before)
 pass('Paused local save with zero traffic')
 await a.toggle('Resume sync')
 await a.settings()
 await a.p.getByText(/All changes synced/).first().waitFor()
 assert(cloud.blobs.size>0&&[...cloud.rows.keys()].some(k=>k.includes('/garments/')))
 pass('Resume queued clothing and private images after reload')
 for(const [label,w,h] of [['ipad-wide',1180,820],['ipad-tall',820,1180],['iphone',390,844]]){
  const b=await device(label,w,h)
  await b.settings();await b.shot('consent')
  await b.toggle('Enable Cloud Sync')
  await b.settings()
  await b.p.getByText(/All changes synced/).first().waitFor()
  await b.shot('synced')
  await b.click('Close')
  await b.p.getByRole('combobox',{name:'Collection'}).selectOption('personal')
  await b.btn('Sample cotton shirt').first().waitFor()
  await b.ctx.close()
  pass(label+' independent device, consent and download')
 }
 // Existing device preferences require an independent migration confirmation.
 const old=await device('legacy',1440,900)
 await old.add('Local cotton shirt')
 await old.settings()
 const checkpoint=cloud.requests
 await old.toggle('Enable Cloud Sync')
 await old.settings()
 await old.p.getByText(/Review your local account/).waitFor()
 assert.equal(cloud.requests,checkpoint)
 await old.click('Review import')
 await old.p.getByText(/and sync to DWear Cloud/).waitFor()
 assert(await old.btn('Import collection').isDisabled())
 await old.click('Cancel')
 pass('Existing wardrobe held and separate review cancellable')
 await old.click('Review import')
 await old.p.getByRole('checkbox').check()
 await old.click('Import collection')
 await old.p.getByText('Import complete',{exact:true}).waitFor()
 await old.p.getByText(/All changes synced/).first().waitFor()
 const posts=cloud.posts
 await old.loginAgain()
 await old.settings()
 await old.p.getByText(/All changes synced/).first().waitFor()
 await old.click('Close')
 for(const name of ['Local cotton shirt','Sample cotton shirt'])await old.btn(name).first().waitFor()
 assert.equal(cloud.posts,posts)
 assert.equal([...cloud.rows.keys()].filter(k=>k.includes('/garments/')).length,2)
 await old.ctx.close()
 pass('Mixed account import keeps local and cloud garments, no duplicate after reauthentication')
 const b=await device('second',1440,900,randomUUID())
 await b.p.evaluate(k=>localStorage.setItem('dwear.cloud.v1.'+k,'enabled'),id)
 await b.p.reload()
 await b.settings()
 assert(await b.btn('Enable Cloud Sync').isDisabled())
 await b.ctx.close()
 pass('Consent isolated by account')
 const other=await device('preview',1440,900,randomUUID(),'https://preview.dwear.pages.dev')
 await other.settings()
 assert.equal(await other.btn('Enable Cloud Sync').count(),0)
 await other.ctx.close()
 pass('Preview hostname ineligible')
 assert.equal(errors+cloud.faults.length,0)
 pass('No runtime, console, HTTP or unexpected route errors')
 }
}finally{await browser.close()}
