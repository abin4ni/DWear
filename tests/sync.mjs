import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { mkdir, mkdtemp, readFile, readdir } from 'node:fs/promises'
import { assets, base, install, bridge } from './sync-browser.mjs'
import { mockCloud } from './sync-mock.mjs'

const dir=resolve('../DWear.local/ProjectArchive/DWear/V0.5.0-alpha.5')
await mkdir(dir+'/.work',{recursive:true})
await mkdir(dir+'/Screenshots',{recursive:true})
const profile=await mkdtemp(dir+'/.work/mock-')
const files=await assets(true)
const cloud=mockCloud()
const userA=randomUUID(), userB=randomUUID()
const trial=owner=>({owner,expires:Date.now()+3600000,run:randomUUID(),label:'Sample account'})
const settings={channel:process.env.BROWSER_CHANNEL||'chrome'}
const browser=await chromium.launch(settings)
const errors=[]
let http=0,consoles=0
let persistent,step='setup'
const pass=label=>{console.log('PASS',label);step=label}
const ok='All changes synced',attention='Sync needs attention'
const wait=async (p,phase=ok)=>p.waitForFunction(s=>window.probe?.status().phase===s,phase,{timeout:12000})
const info=p=>p.evaluate(()=>window.probe.snapshot(window.probe.owner()))
const sync=async p=>{
  const old=await p.evaluate(()=>window.probe.status().last)
  await p.evaluate(()=>window.probe.syncNow())
  await p.waitForFunction(({old,ok})=>window.probe.status().phase===ok&&window.probe.status().last!==old,{old,ok},{timeout:15000})
}
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click({timeout:6000})
const shot=async (p,name)=>{
  await p.waitForTimeout(180)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth+1)))
  await p.screenshot({path:dir+'/Screenshots/sync-'+name+'.png',animations:'disabled'})
}
const rows=p=>p.evaluate(async()=>{
  const r=await window.probe.library.loadLibrary()
  return {items:r.items.map(i=>i.name),stars:r.favorites.length,days:r.journal.length,refs:r.journal[0]?.refs.length}
})
async function prepare(ctx,identity,offline=false){
  const owner=identity?.owner
  const handle=cloud.route(owner)
  const config={DWEAR_TEST_URL:'https://mock.invalid',DWEAR_TEST_PUBLISHABLE_KEY:randomUUID()}
  const marker=randomUUID()
  // Exercise the exact manual proxy, replacing the final network hop only.
  const send=bridge(config,owner,marker,async(url,opt)=>{
    const u=new URL(url)
    assert.equal(u.origin,config.DWEAR_TEST_URL)
    assert.equal(opt.redirect,'error')
    assert.equal(opt.headers.Authorization,'Bearer '+marker)
    const reply=await handle({
      method:()=>opt.method,
      headers:()=>Object.fromEntries(new Headers(opt.headers)),
      postDataBuffer:()=>opt.body,
      postDataJSON:()=>JSON.parse(opt.body)
    },u.pathname,u.searchParams)
    if(reply.body)return new Response(reply.body,{headers:{'Content-Type':reply.contentType}})
    return Response.json(reply.json,{status:reply.status??200})
  })
  await install(ctx,files,identity,send)
  await ctx.addInitScript(flag=>{
    window.online=!flag
    Object.defineProperty(navigator,'onLine',{get:()=>window.online})
  },offline)
  ctx.on('page',p=>{
    p.on('console',msg=>{if(msg.type()==='error')consoles++})
    p.on('pageerror',()=>errors.push('runtime'))
    p.on('response',r=>{if(r.status()>=400)http++})
  })
  return ctx
}
async function device(id,offline=false){
  const ctx=await prepare(await browser.newContext({serviceWorkers:'block'}),id?trial(id):null,offline)
  const p=await ctx.newPage()
  await p.goto(base)
  await p.waitForFunction(()=>!!window.probe)
  return p
}
async function network(p,on){
  await p.evaluate(on=>{window.online=on;dispatchEvent(new Event(on?'online':'offline'))},on)
}
async function add(p,name,category='Tops',image='chore'){
  return p.evaluate(async({name,category,image})=>{
    const {library,defaults}=window.probe
    const blob=await (await fetch('/DWear/demo/'+image+'.webp')).blob()
    const original=await (await fetch('/DWear/demo/ivory.webp')).blob()
    return (await library.createPiece({...defaults(category),name},{original,processed:blob})).id
  },{name,category,image})
}
async function change(p,id,name){
  await p.evaluate(async({id,name})=>{
    const {library,defaults}=window.probe
    const item=(await library.loadLibrary()).items.find(i=>i.id===id)
    await library.mutatePiece(item,name?{...defaults(item.category),name}:undefined)
  },{id,name})
}
let focus
try{
  if(process.argv.includes('--management')){
    const {management}=await import('./management.mjs')
    await management({device,pass,wait,info,click,shot,add,change,rows,sync,network,cloud,userA,userB,base,attention})
  }else{
  const js=(await Promise.all((await readdir('dist/assets')).filter(f=>f.endsWith('.js')).map(f=>readFile('dist/assets/'+f,'utf8')))).join('')
  for(const value of ['__dwearTrial','/__sync','dwear-private','dwear-test-a','Sync now','window.probe','--sync-preview'])assert.ok(!js.includes(value))
  pass('Production bundle excludes the test bridge, identity, remote routes and Sync now')
  let forwarded=0
  const guard=bridge({},userA,'',async()=>{forwarded++;throw Error()})
  for(const [method,path,query] of [
    ['GET','/auth/v1/user',''],
    ['GET','/rest/v1/dwear_images','owner_id=eq.'+userB],
    ['PATCH','/rest/v1/dwear_garments','owner_id=eq.'+userA],
    ['GET','/storage/v1/object/authenticated/dwear-private/'+userB+'/sha256/'+'a'.repeat(64),''],
    ['DELETE','/storage/v1/object/dwear-private/'+userA+'/sha256/'+'a'.repeat(64),'']
  ])await assert.rejects(guard({method:()=>method},path,new URLSearchParams(query)))
  assert.equal(forwarded,0)
  pass('Manual bridge refuses foreign owners, unversioned edits, unrelated paths and hard deletion')
  const guest=await device()
  await add(guest,'Local guest')
  assert.equal(cloud.requests,0)
  await click(guest,'Menu')
  assert.equal(await guest.getByText(ok).count(),0)
  await guest.context().close()
  pass('Guest writes stay local with no cloud requests or synced indicator')

  const first=trial(userA)
  const open=async()=>{
    persistent=await chromium.launchPersistentContext(profile,{...settings,serviceWorkers:'block'})
    await prepare(persistent,first,true)
    const p=await persistent.newPage()
    await p.goto(base)
    await wait(p,'Offline · Saved locally')
    return p
  }
  let a=focus=await open()
  const top=await add(a,'Shirt')
  const bottom=await add(a,'Denim','Bottoms','denim')
  await change(a,top,'Linen')
  await a.evaluate(async({top,bottom})=>{
    const {library,history,ids,savePreference}=window.probe
    const items=(await library.loadLibrary()).items
    const outfit={top:items.find(i=>i.id===top),bottom:items.find(i=>i.id===bottom)}
    const ref=ids(outfit),date='2026-12-21'
    await library.writeFavorite({date,source:'personal',ref,key:history.favoriteKey('personal',ref)},false)
    await library.writeEntry(undefined,history.snapshot(date,outfit,null))
    await savePreference('dwear.collection','personal')
    await savePreference('dwear.weather.v1',JSON.stringify({mode:'Manual',manual:{low:12,high:22},offset:3,enabled:true}))
  },{top,bottom})
  await click(a,'Menu');await shot(a,'desktop-offline')
  assert.ok((await info(a)).first)
  await persistent.close()
  a=focus=await open()
  assert.ok((await info(a)).first)
  assert.equal(cloud.requests,0)
  pass('Offline create/edit and persistent account FIFO survive complete Chrome restart')
  cloud.failUpload=1
  await click(a,'Menu')
  await network(a,true)
  await wait(a,'Changes pending')
  await shot(a,'desktop-pending')
  await wait(a)
  assert.equal(cloud.blobs.size,3)
  assert.equal(cloud.rows.size,9)
  assert.equal((await info(a)).first,undefined)
  assert.equal(cloud.rows.get(userA+'/garments/'+top).version,2)
  pass('Reconnect, interrupted upload retry, image dedup, FK order and server CAS')
  const posts=cloud.posts,pages=cloud.pages
  await sync(a)
  assert.equal(cloud.posts,posts)
  assert.ok(cloud.pages>pages+5)
  pass('Repeated sync is idempotent with identical timestamps and capped pages')
  cloud.failPage=1
  const b=focus=await device(userA)
  await wait(b,'Changes pending')
  assert.equal((await rows(b)).items.length,0)
  await wait(b)
  const received=await rows(b)
  assert.ok(received.items.includes('Linen')&&received.stars===1&&received.days===1&&received.refs===2)
  assert.equal((await info(b)).state.prefs['dwear.collection'],'personal')
  assert.equal(JSON.parse((await info(b)).state.prefs['dwear.weather.v1']).offset,3)
  const downloads=cloud.downloads
  await sync(b)
  assert.equal(cloud.downloads,downloads)
  pass('Second isolated browser pulls outfits, preferences and cached images after an interrupted page')
  await click(b,'Menu')
  for(const [label,width,height] of [['desktop',1440,900],['ipad-landscape',1180,820],['ipad-portrait',820,1180],['iphone',390,844]]){
    await b.setViewportSize({width,height})
    await shot(b,label+'-synced')
  }
  cloud.delay=100
  await click(b,'Sync now');await wait(b,'Syncing…');await shot(b,'iphone-syncing')
  await wait(b);cloud.delay=0
  pass('Account menu layouts, Sync now and syncing/synced states')
  cloud.loseWrite=1
  await change(b,top,'Edited on B')
  await wait(b,'Changes pending')
  await wait(b)
  await sync(a)
  assert.ok((await rows(a)).items.includes('Edited on B'))
  assert.equal(cloud.rows.get(userA+'/garments/'+top).version,3)
  pass('Lost write response safely acknowledged by operation ID, B edits reach A')
  await network(a,false)
  await change(a,top,'Stale device')
  await change(b,top)
  await wait(b)
  await network(a,true)
  await wait(a,attention)
  const conflict=(await info(a)).state.conflict
  assert.ok(conflict.remote.deleted_at&&conflict.job.value.name==='Stale device')
  assert.ok(cloud.rows.get(userA+'/garments/'+top).deleted_at)
  await shot(a,'desktop-conflict')
  pass('Offline stale edit stops, preserves both sides and cannot resurrect a tombstone')
  const c=focus=await device(userA)
  await wait(c)
  const after=await rows(c)
  assert.deepEqual(after.items,['Denim'])
  assert.ok(after.refs===2&&after.days===1)
  pass('Deletion reaches new device without losing Journal images')
  const other=focus=await device(userB)
  await wait(other)
  assert.equal((await rows(other)).items.length,0)
  let release
  cloud.hold=new Promise(r=>release=r)
  await add(other,'Private B')
  await wait(other,'Syncing…')
  await click(other,'Menu');await click(other,'Sign out')
  await other.waitForFunction(()=>window.probe?.owner()==='guest')
  release();cloud.hold=null
  assert.equal((await rows(other)).items.length,0)
  assert.equal((await info(a)).state.conflict.job.value.name,'Stale device')
  pass('Account B starts empty, sign-out isolates old requests from Guest and A')
  await network(c,false)
  await change(c,bottom,'Offline edit')
  await change(b,bottom,'Online edit')
  await wait(b)
  await network(c,true)
  await wait(c,attention)
  const saved=(await info(c)).state.conflict
  assert.equal(saved.remote.payload.data.name,'Online edit')
  assert.equal(saved.job.value.name,'Offline edit')
  pass('Two live edits retain the rejected local change and newer server version')

  cloud.corrupt=true
  const bad=focus=await device(userA)
  await wait(bad,attention)
  assert.equal((await rows(bad)).days,0)
  assert.equal(Object.keys((await info(bad)).state.heads).length,0)
  cloud.corrupt=false
  await sync(bad)
  assert.equal((await rows(bad)).days,1)
  pass('Corrupted photo blocks all pull data and heads, manual retry succeeds')

  const guarded=await c.evaluate(async()=>{
    const {backup}=window.probe
    const content=await backup.exportBackup(()=>{})
    const parsed=await backup.inspectBackup(content,()=>{})
    try{await backup.restoreBackup(parsed);return false}
    catch(e){return e.message.includes('pending sync changes')}
  })
  assert.equal(guarded,true)
  assert.equal((await info(c)).state.conflict.job.value.name,'Offline edit')
  await bad.evaluate(async()=>{
    const {backup}=window.probe
    await backup.restoreBackup(await backup.inspectBackup(await backup.exportBackup(()=>{}),()=>{}))
  })
  await bad.reload()
  await wait(bad,attention)
  assert.ok((await info(bad)).state.legacy)
  assert.equal((await rows(bad)).days,1)
  pass('Backup preserves Journal photos, pending restore rejected and clean restore held locally')

  const rejected=await bad.evaluate(async()=>{
    const {library,verifyPhoto}=window.probe
    const image=await (await fetch('/DWear/demo/chore.webp')).blob()
    const hash=await library.imageId(image)
    await verifyPhoto(hash,image,true)
    let n=0
    for(const blob of [new Blob([image],{type:'image/png'}),new Blob([image],{type:'text/html'}),
      new Blob([image,new Uint8Array(25*1024*1024)],{type:image.type})]){
      try{await verifyPhoto(await library.imageId(blob),blob)}catch{n++}
    }
    return n
  })
  assert.equal(rejected,3)
  pass('Reject MIME mismatch, disallowed content type and files above 25 MiB')

  const oldId=randomUUID()
  const legacyCtx=await prepare(await browser.newContext(),trial(oldId))
  const old=focus=await legacyCtx.newPage()
  await old.goto(base+'brand/dwear.png')
  await old.evaluate(async id=>{
    localStorage.setItem('dwear.collection.'+id,'demo')
    await new Promise((resolve,reject)=>{
      const r=indexedDB.open('dwear-wardrobe.'+id,2)
      r.onupgradeneeded=()=>{
        const g=r.result.createObjectStore('garments',{keyPath:'id'})
        for(const ref of ['originalRef','processedRef'])g.createIndex(ref,ref)
        r.result.createObjectStore('images').put(new Blob(['legacy']),'old')
        r.result.createObjectStore('favorites',{keyPath:'key'})
        r.result.createObjectStore('journal',{keyPath:'date'}).createIndex('refs','refs',{multiEntry:true})
      }
      r.onsuccess=()=>{r.result.close();resolve()}
      r.onerror=reject
    })
  },oldId)
  const before=cloud.requests
  await old.goto(base)
  await wait(old,attention)
  await add(old,'Local only')
  await wait(old,attention)
  assert.equal((await info(old)).state.legacy,true)
  assert.equal(await old.evaluate(async()=>{
    let blob
    await window.probe.library.transaction('readonly',(_,images)=>{
      const r=images.get('old')
      r.onsuccess=()=>{blob=r.result}
    })
    return blob.text()
  }),'legacy')
  assert.equal(cloud.requests,before)
  pass('Version 2 data and subsequent edits remain local under migration hold')

  const one=focus=await device(randomUUID())
  await wait(one)
  const twin=await one.context().newPage()
  await twin.goto(base)
  await wait(twin)
  const writes=cloud.posts
  await add(one,'Shared')
  await Promise.all([sync(one),sync(twin)])
  assert.equal(cloud.posts-writes,3)
  assert.deepEqual((await rows(twin)).items,['Shared'])
  pass('Two tabs serialize one outbox through Web Locks without duplicate writes')
  await one.context().close()

  const timeout=focus=await device(randomUUID())
  await wait(timeout)
  await timeout.evaluate(()=>{
    const native=window.fetch
    let n=0
    window.fetch=(input,opts)=>{
      if(String(input).startsWith('/__sync')&&n++<4)return Promise.reject(new DOMException('Timeout','TimeoutError'))
      return native(input,opts)
    }
    window.attempts=()=>n
    window.probe.syncNow()
  })
  await wait(timeout,attention)
  assert.equal(await timeout.evaluate(()=>window.attempts()),4)
  await sync(timeout)
  pass('Injected timeout stops after four attempts and permits a manual retry')
  await timeout.evaluate(()=>{
    window.fetch=async()=>new Response('',{status:401})
    window.probe.syncNow()
  })
  await timeout.waitForFunction(()=>window.probe?.owner()==='guest')
  pass('Expired test session stops the engine and returns to Guest')
  }
  assert.deepEqual(cloud.faults,[])
  assert.deepEqual(errors,[])
  assert.equal(http,cloud.expected)
  assert.ok(consoles<=cloud.expected+1)
  console.log('MOCK HTTP errors='+http+' expected='+cloud.expected+' console errors='+consoles+' runtime errors='+errors.length)
  pass('Runtime clean. HTTP failures limited to injected interruptions and intentional CAS replay')
} catch(e) {
  if(process.argv.includes('--management'))console.error(e.name,e.stack?.match(/management.mjs:\d+/)?.[0],e.message.slice(0,130))
  console.error('FAILED after',step,'| fixture errors',cloud.faults,'| type',e.name,'| source',e.stack?.match(/sync.mjs:\d+/)?.[0])
  if(focus&&!focus.isClosed())console.error('Safe state',await focus.evaluate(()=>window.probe?.status()).catch(()=>null))
  process.exitCode=1
} finally {await persistent?.close();await browser.close()}
