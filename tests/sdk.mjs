// Run against a configured production build. Only Auth HTTP responses are mocked.
// Use an ephemeral Chromium context, never send requests to external servers.
import { chromium } from 'playwright-core'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { deepStrictEqual } from 'node:assert'
import { loadEnv } from 'vite'
import { readCloudflareHeaders } from './cloudflare-headers.mjs'

const readJson=file=>JSON.parse(readFileSync(file,'utf8'))
const pkg=readJson('package.json')
const lock=readJson('package-lock.json').packages
const name='@supabase/supabase-js'
const version='2.120.1'
function check(value){ if(!value)throw Error('Condition not met') }
for(const field of ['version','dependencies','devDependencies'])deepStrictEqual(pkg[field],lock[''][field])
check(pkg.dependencies[name]===version)
check(lock['node_modules/'+name].version===version)
for(const [path,record] of Object.entries(lock).filter(([p])=>p.startsWith('node_modules/@supabase/'))){
  check(readJson(path+'/package.json').version===record.version)
  check(record.resolved.startsWith('https://registry.npmjs.org/') && record.integrity.startsWith('sha512-'))
}
const pass=label=>console.log('PASS',label)
pass('package.json, package-lock.json and installed packages match, supabase-js 2.120.1')
const files=readdirSync('dist/assets').filter(path=>path.endsWith('.js'))
const sdkFile=files.find(path=>{
  const js=readFileSync('dist/assets/'+path,'utf8')
  return js.includes(version)&&js.includes('code_challenge_method')
})
check(sdkFile)
for(const file of ['index.html',...files.map(path=>'assets/'+path)]){
  check(!/cdn\.jsdelivr\.net|unpkg\.com|esm\.sh\/.*supabase/i.test(readFileSync('dist/'+file,'utf8')))
}
pass('Production output includes npm SDK and no CDN loader')
const url=loadEnv('production','.','VITE_SUPABASE_').VITE_SUPABASE_URL?.trim()
if(!url)throw Error('Run the configured production build first')
const service=new URL(url).origin
const origins={local:'http://127.0.0.1:4204/DWear/',pages:'https://abin4ni.github.io/DWear/',cloudflare:'https://dwear.pages.dev/'}
const target=process.argv[2]??'local'
check(Object.hasOwn(origins,target))
const base=origins[target]
// Intercepted responses use the exact policy emitted by the Cloudflare build.
const staticHeaders=target==='cloudflare'?readCloudflareHeaders(service):{}
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
const ctx=await browser.newContext({serviceWorkers:'block'})
const page=await ctx.newPage()
page.setDefaultTimeout(7000)
const button=name=>page.getByRole('button',{name,exact:true})
const click=name=>button(name).click()
const fixture={id:randomUUID(),role:'authenticated',user_metadata:{full_name:'Test account'}}
const code=randomUUID()
let challenge,access,refresh
let loaded=false,exchanges=0,verified=0,renewed=0,signouts=0,errors=0
let step='initialization'
page.on('console',event=>{if(event.type()==='error')errors++})
page.on('pageerror',()=>errors++)
page.on('response',r=>{if(r.status()>=400)errors++})
await ctx.route('**/*',async route=>{
  const req=route.request(), u=new URL(req.url())
  try{
    if(u.href.startsWith(base)){
      const path=u.pathname.slice(new URL(base).pathname.length)||'index.html'
      check(/^(index\.html|(assets|brand|demo)\/[\w.-]+)$/.test(path))
      if(path==='assets/'+sdkFile)loaded=true
      return await route.fulfill({path:'dist/'+path,headers:staticHeaders})
    }
    check(u.origin===service && u.pathname.startsWith('/auth/v1/'))
    const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS',
      'access-control-allow-headers':req.headers()['access-control-request-headers']||'*'}
    if(req.method()==='OPTIONS')return await route.fulfill({headers,status:204})
    const params=u.searchParams
    if(u.pathname==='/auth/v1/authorize'){
      check(params.get('redirect_to')===base&&params.get('provider')==='google'&&!params.get('scopes'))
      challenge=params.get('code_challenge')
      check(challenge && params.get('code_challenge_method')?.toLowerCase()==='s256')
      return await route.fulfill({status:302,headers:{location:base+'?code='+code}})
    }
    if(u.pathname==='/auth/v1/token'){
      const data=req.postDataJSON()
      if(params.get('grant_type')==='pkce'){
        check(data.auth_code===code && createHash('sha256').update(data.code_verifier).digest('base64url')===challenge)
        exchanges++
      }else{
        check(params.get('grant_type')==='refresh_token'&&refresh&&data.refresh_token===refresh)
        renewed++
      }
      access=randomUUID();refresh=randomUUID()
      return await route.fulfill({headers,json:{access_token:access,refresh_token:refresh,expires_in:3600,token_type:'bearer',user:fixture}})
    }
    check(access && req.headers().authorization==='Bearer '+access)
    if(u.pathname==='/auth/v1/user'){
      verified++
      return await route.fulfill({headers,json:fixture})
    }
    check(u.pathname==='/auth/v1/logout' && params.get('scope')==='local')
    signouts++
    return await route.fulfill({headers,status:204})
  }catch{errors++;await route.abort().catch(()=>{})}
})
try{
  console.log('Chrome',browser.version(),'actual bundled SDK with intercepted Auth responses')
  await page.goto(base+'#/today')
  await click('Menu');await click('Sign in')
  check(loaded && await button('Continue with Google').isEnabled())
  step='Google provider and PKCE'
  await Promise.all([page.waitForEvent('load'),click('Continue with Google')])
  await click('Menu')
  await page.getByText('Test account').waitFor()
  check(exchanges===1 && verified>0 && page.url()===base+'#/today')
  pass('Real npm SDK: Google redirect, S256 PKCE verification, single exchange and clean return route')
  step='restore'
  const before=verified
  await page.reload()
  await click('Menu')
  await page.getByText('Test account').waitFor()
  check(verified>before && exchanges===1)
  pass('Real npm SDK: session restored and user verified after reload')
  step='refresh'
  // Expire only the synthetic session in this isolated test profile.
  await page.evaluate(()=>{
    const k=Object.keys(localStorage).find(k=>k.startsWith('dwear.auth.')&&JSON.parse(localStorage.getItem(k)).expires_at)
    const session=JSON.parse(localStorage.getItem(k))
    session.expires_at=Math.floor(Date.now()/1000)-1
    localStorage.setItem(k,JSON.stringify(session))
  })
  await page.reload()
  await click('Menu')
  await page.getByText('Test account').waitFor()
  check(renewed===1)
  pass('Real npm SDK: refresh after simulated expiry')
  if(process.argv[3]==='--rollback'){
    step='rollback'
    check(target==='cloudflare')
    const consent='dwear.cloud.v1.'+fixture.id
    await page.evaluate(k=>localStorage.setItem(k,'enabled'),consent)
    await page.reload()
    await click('Menu')
    await page.getByText('Cloud Sync · Paused').waitFor()
    check(await button('Sync now').count()===0)
    await page.reload()
    await page.getByRole('link',{name:'Wardrobe',exact:true}).click()
    await page.getByRole('combobox',{name:'Collection'}).selectOption('personal')
    await click('Add clothing')
    await page.getByLabel('Photo library',{exact:true}).setInputFiles('public/demo/poplin.webp')
    await page.getByRole('img',{name:'Processed photo'}).waitFor()
    await click('Next')
    await page.getByLabel('Name',{exact:true}).fill('Rollback shirt')
    await click('Save to wardrobe')
    await button('Rollback shirt').first().waitFor()
    await page.reload()
    await button('Rollback shirt').first().waitFor()
    const queued=await page.evaluate(async id=>{
      const db=await new Promise((resolve,reject)=>{
        const r=indexedDB.open('dwear-wardrobe.'+id)
        r.onsuccess=()=>resolve(r.result)
        r.onerror=()=>reject(r.error)
      })
      const request=db.transaction('outbox').objectStore('outbox').getAll()
      db.close()
      return new Promise(resolve=>{request.onsuccess=()=>resolve(request.result.map(j=>j.table))})
    },fixture.id)
    check(await page.evaluate(k=>localStorage.getItem(k),consent)==='paused')
    for(const table of ['images','garments','preferences'])check(queued.includes(table))
    check(errors===0)
    pass('Rollback pauses consent, persists photo, garment and preference jobs across reload with no sync traffic')
    await click('Menu')
  }
  step='sign-out'
  await Promise.all([page.waitForEvent('load'),click('Sign out')])
  await click('Menu')
  await button('Sign in').waitFor()
  check(signouts===1 && exchanges===1 && errors===0)
  pass('Real npm SDK: local sign-out, guest restored, zero console/runtime/HTTP errors or unexpected requests')
}catch{
  console.error('FAILED',step,'(sensitive response details omitted)')
  process.exitCode=1
}finally{await browser.close()}
