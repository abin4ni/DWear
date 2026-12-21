import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { build } from 'vite'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const dir=resolve('../DWear.local/ProjectArchive/DWear/V0.5.0-C.3')
const base='http://127.0.0.1:4204/DWear/'
const results=[]
const pass=label=>{results.push(label);console.log('PASS',label)}
const errors=[]
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
const ctx=await browser.newContext()
const page=await ctx.newPage()
page.setDefaultTimeout(5000)
const button=name=>page.getByRole('button',{name,exact:true})
const click=name=>button(name).click()
const wait=text=>page.getByText(text,{exact:false}).first().waitFor()
const close=()=>click('Close')
const menu=()=>click('Menu')
const signin=async()=>{await menu();await click('Sign in')}
const shots=resolve(dir,'Screenshots')
await mkdir(shots,{recursive:true})
await mkdir(resolve(dir,'TestResults'),{recursive:true})
const shot=async name=>{
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.ok(!new URL(page.url()).search)
  await page.screenshot({path:resolve(shots,name+'.png'),animations:'disabled'})
}
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222']
const service='https://fixture-only.supabase.co'
let assets,action='A',count=0
async function bundle(configured){
  // In-memory fixture only. No real credentials or persisted test builds.
  process.env.VITE_SUPABASE_URL=configured?service:''
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY=configured?'sb_publishable_mock_only':''
  const output=await build({mode:'auth-test',plugins:[{
    name:'mock-installed-sdk',
    enforce:'pre',
    resolveId(id){if(id==='@supabase/supabase-js')return '\\0mock-auth-sdk'},
    load(id){if(id==='\\0mock-auth-sdk')return mock}
  }],logLevel:'silent',build:{write:false}})
  assets=new Map(output.output.map(f=>[f.fileName,f.code??f.source]))
}
const mock=`export function createClient(url,key,{auth:o}){
  window.fixtureClients=(window.fixtureClients||0)+1
  if(o.flowType!=='pkce'||o.detectSessionInUrl||!o.autoRefreshToken||!o.persistSession)throw Error('options')
  const read=()=>JSON.parse(localStorage.getItem(o.storageKey)||'null')
  const result=data=>Promise.resolve({data,error:null})
  return {auth:{
    signInWithOAuth({provider,options}){
      if(provider!=='google'||options.scopes||!options.skipBrowserRedirect)throw Error('provider')
      return result({url:url+'/auth/v1/authorize?redirect_to='+encodeURIComponent(options.redirectTo)})
    },
    exchangeCodeForSession(code){
      sessionStorage.calls=String(Number(sessionStorage.calls||0)+1)
      if(code==='failure')return Promise.resolve({error:true})
      if(code==='timeout')return new Promise(()=>{})
      const session={user:{id:code==='A'?'${ids[0]}':'${ids[1]}',user_metadata:{full_name:'Sample '+code}},expires_at:Math.floor(Date.now()/1000)+3600}
      localStorage.setItem(o.storageKey,JSON.stringify(session))
      return result({session})
    },
    getSession(){return result({session:read()})},
    getUser(){return result({user:read()?.user})},
    signOut({scope}){if(scope!=='local')throw Error('scope');localStorage.removeItem(o.storageKey);return result({})},
    onAuthStateChange(fn){window.change=fn}
  }}
}`
page.on('console',m=>{if(m.type()==='error')errors.push('console')})
page.on('pageerror',()=>errors.push('runtime'))
page.on('response',r=>{if(r.status()>=400)errors.push('http')})
await ctx.route('**/*',async route=>{
  const url=new URL(route.request().url())
  if(url.origin===service && url.pathname==='/auth/v1/authorize'){
    count++
    assert.equal(url.searchParams.get('redirect_to'),base)
    return route.fulfill({status:302,headers:{location:base+(action==='cancel'?'?error=access_denied':'?code='+action)}})
  }
  if(url.href.startsWith(base)){
    const path=url.pathname.substring(7)||'index.html'
    if(assets.has(path))return route.fulfill({contentType:path.endsWith('html')?'text/html':path.endsWith('.css')?'text/css':'text/javascript',body:assets.get(path)})
    if(/^(demo|brand)\/[a-z]+\.(png|webp)$/.test(path))return route.fulfill({path:resolve('public',path)})
  }
  if(url.protocol==='blob:')return route.continue()
  errors.push('unexpected request')
  return route.abort()
})
async function attempt(mode){
  action=mode
  await signin()
  await Promise.all([page.waitForEvent('load',{timeout:16000}),click('Continue with Google')])
  await button('Menu').waitFor({timeout:16000})
  assert.equal(new URL(page.url()).search,'')
}
async function logout(){
  await menu()
  await Promise.all([page.waitForEvent('load'),click('Sign out')])
  await menu()
  await button('Sign in').waitFor()
  await close()
}
async function saveLook(){
  await page.getByRole('link',{name:'Today'}).click()
  await click('Favorite outfit')
  await page.locator('[aria-label="Favorite outfit"][aria-pressed=true]').waitFor()
  await click('Wear today')
  await click('Confirm wear')
  await page.getByRole('dialog').waitFor({state:'hidden'})
}
async function backup(){
  await menu();await click('Data & Backup')
  const [download]=await Promise.all([page.waitForEvent('download'),click('Export backup')])
  const chunks=[]
  for await(const chunk of await download.createReadStream())chunks.push(chunk)
  await close()
  const bytes=Buffer.concat(chunks)
  const manifest=JSON.parse(bytes.toString('utf8',80,80+parseInt(bytes.toString('ascii',8,16),16)))
  assert.ok(!JSON.stringify(manifest).includes('dwear.auth.'))
  return {bytes,manifest}
}
async function inspect(bytes,valid){
  await menu();await click('Data & Backup')
  await page.locator('[aria-label="Backup file"]').setInputFiles({name:'fixture.dwear',mimeType:'application/octet-stream',buffer:bytes})
  await wait(valid?'Backup verified':'another account')
  await close()
}
try{
  await bundle(false)
  await page.goto(base)
  await signin();await wait('not configured')
  assert.equal(count,0)
  assert.equal(await page.evaluate(()=>window.fixtureClients||0),0)
  await shot('guest');await click('Continue as guest')
  await saveLook()
  const guest=await backup()
  assert.equal(guest.manifest.owner,'guest')
  const legacy={...guest.manifest,format:1,app:'0.4.0'}
  delete legacy.owner
  const json=Buffer.from(JSON.stringify(legacy))
  const old=Buffer.concat([Buffer.from('DWEAR01\n'+json.length.toString(16).padStart(8,'0')+createHash('sha256').update(json).digest('hex')),json])
  await inspect(old,true)
  pass('No configuration: guest only, original DB and legacy guest backup accepted')
  await bundle(true)
  await page.reload()
  await signin()
  for(const [name,width,height] of [['desktop',1440,900],['ipad',820,1180],['iphone',390,844]]){
    await page.setViewportSize({width,height})
    await shot(name+'-login')
  }
  await close()
  pass('Mock SDK: responsive sign-in at three viewports with guest warning')
  await attempt('cancel');await wait('cancelled')
  await shot('cancelled')
  await attempt('failure');await wait('unavailable')
  await attempt('timeout');await wait('unavailable')
  pass('Mock SDK: cancellation, exchange error, timeout and URL cleanup')
  await attempt('A')
  await wait('guest wardrobe stays')
  assert.equal(new URL(page.url()).hash,'#/today')
  const calls=await page.evaluate(()=>sessionStorage.calls)
  await page.goto(base+'?code=A')
  await wait('already used')
  assert.equal(await page.evaluate(()=>sessionStorage.calls),calls)
  await page.reload();await menu();await wait('Sample A')
  await shot('account');await close()
  await inspect(old,false)
  const empty=await backup()
  assert.equal(empty.manifest.owner,ids[0])
  assert.equal(empty.manifest.journal.length+empty.manifest.favorites.length,0)
  pass('Mock SDK: PKCE options, approved redirect, verified restore, replay blocked, no guest import')
  await saveLook()
  await page.getByRole('link',{name:'Wardrobe'}).click()
  await click('Add clothing')
  await page.getByLabel('Photo library',{exact:true}).setInputFiles('public/demo/polo.webp')
  await click('Next')
  await page.getByLabel('Name',{exact:true}).fill('Sample coat A')
  await click('Save to wardrobe')
  await page.getByRole('dialog').waitFor({state:'hidden'})
  const a=await backup()
  assert.equal(a.manifest.garments.length,1)
  assert.ok(a.manifest.images.length)
  assert.equal(a.manifest.preferences['dwear.collection'],'personal')
  await inspect(a.bytes,true)
  await page.evaluate(()=>window.change('TOKEN_REFRESHED',JSON.parse(localStorage.getItem('dwear.auth.fixture-only.supabase.co'))))
  await menu();await wait('Sample A');await close()
  await page.getByRole('link',{name:'Today'}).click()
  await page.getByLabel('Collection',{exact:true}).selectOption('demo')
  await menu();await click('Data & Backup')
  await page.locator('[aria-label="Backup file"]').setInputFiles({name:'fixture.dwear',mimeType:'application/octet-stream',buffer:a.bytes})
  await click('Review restore')
  await Promise.all([page.waitForEvent('load'),click('Replace all data')])
  await wait('Backup restored.')
  assert.equal((await backup()).manifest.preferences['dwear.collection'],'personal')
  pass('Mock SDK: same-owner refresh and complete account restore')
  await logout()
  assert.deepEqual((await backup()).manifest.journal,guest.manifest.journal)
  await inspect(a.bytes,false)
  await attempt('B')
  const b=await backup()
  assert.equal(b.manifest.owner,ids[1])
  assert.equal(b.manifest.images.length+b.manifest.garments.length,0)
  assert.equal(b.manifest.preferences['dwear.collection'],null)
  assert.equal(b.manifest.favorites.length+b.manifest.journal.length,0)
  await inspect(a.bytes,false)
  await inspect(guest.bytes,false)
  await logout()
  await attempt('A')
  const again=(await backup()).manifest
  assert.deepEqual(again.journal,a.manifest.journal)
  assert.deepEqual(again.garments,a.manifest.garments)
  assert.deepEqual(again.images,a.manifest.images)
  pass('Mock SDK: guest, A, B isolation, sign-out, separate backup scopes and return to A')
  const second=await ctx.newPage()
  await second.goto(base)
  await second.getByRole('button',{name:'Menu'}).click()
  await second.getByText('Sample A').waitFor()
  await logout()
  await second.getByRole('dialog').waitFor({state:'hidden'})
  await second.getByRole('button',{name:'Menu'}).click()
  await second.getByRole('button',{name:'Sign in'}).waitFor()
  await second.close()
  pass('Mock SDK: other tab drops the account on local sign-out')
  await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',{value:false}))
  await page.reload()
  await wait('Sign-in unavailable')
  await menu();await button('Sign in').waitFor()
  assert.deepEqual(errors,[])
  pass('Mock SDK: offline guest fallback, no unexpected HTTP, runtime or console errors')
  await writeFile(resolve(dir,'TestResults/auth-results.json'),JSON.stringify({mock:true,browser:browser.version(),results,errors},null,2))
}finally{await browser.close()}
