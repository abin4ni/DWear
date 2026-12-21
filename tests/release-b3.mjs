// Headless B.3 release exercise. --offline has no way to select a live origin.
import { readFileSync } from 'node:fs'
import { verifyTarget } from './cloud-safety.mjs'
import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import { chromium } from 'playwright-core'
import { assets, base, bridge, install } from './sync-browser.mjs'
import { mockCloud } from './sync-mock.mjs'
import { restoreProbes } from './restore-probes.mjs'

const attention='Sync needs attention', ok='All changes synced'
const wait=(p,phase=ok)=>p.waitForFunction(s=>window.probe?.status().phase===s,phase,{timeout:90000})
const info=p=>p.evaluate(()=>window.probe.snapshot(window.probe.owner()))
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click({timeout:10000})
async function sync(p){
  const old=await p.evaluate(()=>window.probe.status().last)
  await p.evaluate(()=>window.probe.syncNow())
  await p.waitForFunction(({old,ok})=>window.probe.status().phase===ok&&window.probe.status().last!==old,{old,ok},{timeout:90000})
}
const network=(p,on)=>p.evaluate(on=>{window.online=on;dispatchEvent(new Event(on?'online':'offline'))},on)
const change=(p,id,name)=>p.evaluate(async({id,name})=>{
  const {library,defaults}=window.probe
  const item=(await library.loadLibrary()).items.find(i=>i.id===id)
  await library.mutatePiece(item,name?{...defaults(item.category),name}:undefined)
},{id,name})
const rows=p=>p.evaluate(async()=>{
  const r=await window.probe.library.loadLibrary()
  return {items:r.items.map(i=>i.name),stars:r.favorites.length,days:r.journal.length,refs:r.journal[0]?.refs.length}
})

async function seed(page){
  await page.goto(base+'?guest')
  await page.waitForFunction(()=>window.probe?.owner()==='guest')
  const date=[randomInt(3000,9500),randomInt(1,13),randomInt(1,29)].map(n=>String(n).padStart(2,'0')).join('-')
  return page.evaluate(async date=>{
    const {library,defaults,ids,history}=window.probe
    const png=()=>{
      const c=document.createElement('canvas')
      c.width=320;c.height=40
      c.getContext('2d').fillText(crypto.randomUUID(),4,25)
      return new Promise(resolve=>c.toBlob(resolve,'image/png'))
    }
    const original=await png()
    const add=async(category,name)=>library.createPiece({...defaults(category),name},{original,processed:await png()})
    const top=await add('Tops','Cotton shirt')
    const bottom=await add('Bottoms','Jeans')
    const items=(await library.loadLibrary()).items
    const outfit={top:items.find(g=>g.id===top.id),bottom:items.find(g=>g.id===bottom.id)}
    const ref=ids(outfit)
    await library.writeFavorite({date,source:'personal',ref,key:history.favoriteKey('personal',ref)},false)
    await library.writeEntry(undefined,history.snapshot(date,outfit,null))
    // Never include account-global preferences in this synthetic import.
    for(const k of ['dwear.collection','dwear.weather.v1'])localStorage.removeItem(k)
    return top.id
  },date)
}

async function exercise(config,runFoundation,readiness=false){
  const cloud=config?null:mockCloud()
  const mark=label=>console.log(config?'REAL CHECK':'OFFLINE MOCK',label)
  const pass=label=>mark('PASS '+label)
  const identity=which=>{
    if(!config)return {owner:randomUUID(),expires:Date.now()+3600000}
    const token=config['DWEAR_TEST_'+which]
    const {sub:owner,exp}=JSON.parse(Buffer.from(token.split('.')[1],'base64url'))
    return {owner,expires:exp*1000}
  }
  const userA=identity('A'),userB=identity('B')
  const probes=config&&restoreProbes(config,userA.owner,mark)
  mark('Headless Chrome and isolated Vite build')
  const files=await assets(true)
  const browser=await chromium.launch({channel:'chrome'})
  const allowed={images:new Set(),garments:new Set(),favorites:new Set(),journal:new Set(),preferences:new Set()}
  const created=new Set(),uploads=new Set(),restores=new Map()
  let armed=false,copy=false,violations=0,runtime=0,writes=0
  try{
    if(config&&!readiness){
      await probes.preflight()
      mark('B.1 ordinary accounts, tables, tombstones and private Storage')
      await runFoundation()
      await probes.forbidden()
    }
    const device=async identity=>{
      const ctx=await browser.newContext({serviceWorkers:'block',acceptDownloads:false})
      const {owner}=identity
      const send=config?bridge(config,owner,config[identity===userA?'DWEAR_TEST_A':'DWEAR_TEST_B']):cloud.route(owner)
      const scoped=async(req,path,q)=>{
        const method=req.method()
        const table=path.split('dwear_')[1]
        const storage=path.startsWith('/storage/')
        const key=storage?path.split('/').at(-1):method==='POST'?req.postDataJSON().record_key:q.get('record_key')?.slice(3)
        const slot=table+'/'+key
        try {
          if(method!=='GET'){
            writes++
            assert.ok(armed && identity===userA)
            if(method==='PATCH'){
              assert.ok(created.has(slot))
              const patch=req.postDataJSON()
              if(patch.restore_version)restores.set(slot,patch)
            }
            if(copy && table==='garments' && method==='POST' && /^[a-f0-9-]{36}$/.test(key)){
              allowed.garments.add(key);copy=false
            }
          }
          if(!storage && method==='GET' && q.has('select')){
            // Keep the engine's owner, ordering and cursor. Never download other test runs.
            const keys=[...allowed[table]]
            if(!keys.length)keys.push('empty_'+randomUUID())
            assert.ok(keys.every(k=>/^[a-z0-9_.-]+$/i.test(k)))
            q.set('and','(record_key.in.('+keys.map(k=>'"'+k+'"').join(',')+'))')
          }else assert.ok(allowed[storage?'images':table].has(key))
        }catch{violations++;throw Error('Fixture scope')}
        const reply=await send(req,path,q)
        if(method==='GET' && !storage && q.has('select') && (reply.status??200)<300){
          const list=reply.json??JSON.parse(reply.body)
          if(!Array.isArray(list)||list.some(row=>!allowed[table].has(row.record_key))){
            violations++;throw Error('Unexpected fixture')
          }
        }
        if(method==='POST' && (reply.status??200)<300){
          if(storage)uploads.add(key)
          else created.add(slot)
        }
        return reply
      }
      await install(ctx,files,{...identity,run:randomUUID(),label:'Test account'},scoped)
      await ctx.addInitScript(()=>{
        window.online=true
        Object.defineProperty(navigator,'onLine',{get:()=>window.online})
      })
      ctx.on('page',p=>p.on('pageerror',()=>runtime++))
      const p=await ctx.newPage()
      await p.goto(base)
      await wait(p)
      return p
    }
    const show=async p=>{await click(p,'Menu');await click(p,'Data & Storage')}
    const has=(p,v)=>p.getByText(v,{exact:false}).first().waitFor({timeout:30000})
    const overview=p=>p.evaluate(async()=>{
      const {guest,meta,cloud,pending,bytes}=await window.probe.migration.overview()
      return {guest,cloud,pending,bytes,conflict:!!meta?.conflict,m:meta?.migration}
    })
    mark('Guest seed and consent boundary')
    const a=await device(userA)
    const guest=await a.context().newPage()
    const top=await seed(guest)
    await guest.close()
    const keys=await a.evaluate(async()=>(await window.probe.migration.review('Guest')).jobs.map(j=>[j.table,j.key]))
    for(const [table,key] of keys)allowed[table].add(key)
    assert.deepEqual(Object.values(allowed).map(set=>set.size),[3,2,1,1,0])
    await sync(a)
    assert.equal(Object.keys((await info(a)).state.heads).length,0)
    assert.equal((await overview(a)).guest,4)
    await show(a);await has(a,'Guest collection found')
    await click(a,'Review import');await has(a,'Original / processed')
    assert.ok(await a.getByRole('button',{name:'Import collection'}).isDisabled())
    await click(a,'Cancel')
    assert.equal(writes,0)
    pass('Guest detected, no automatic upload, Guest controls isolated and consent required')
    await network(a,false)
    await click(a,'Review import')
    await a.getByRole('checkbox').check({timeout:5000})
    await click(a,'Import collection')
    await has(a,'Import in progress')
    const m=(await overview(a)).m
    assert.equal(m.total,(await overview(a)).pending)
    await click(a,'Cancel remaining')
    await has(a,'Import paused')
    await a.reload();await wait(a,attention)
    assert.equal((await overview(a)).m.id,m.id)
    assert.equal((await overview(a)).guest,4)
    assert.equal(writes,0)
    pass('Offline import persists manifest, pause across reload keeps guest and queued work')
    mark('Resume upload and verify image hashes')
    armed=true
    await show(a);await click(a,'Resume import')
    await wait(a)
    await has(a,'Import complete')
    await wait(a)
    const stats=await overview(a)
    assert.equal(stats.pending,0)
    assert.equal(stats.cloud,stats.bytes)
    assert.equal(uploads.size,3)
    assert.equal(created.size,7)
    pass('Paused uploads resume, accurate pending count and three deduplicated images')
    const again=await a.evaluate(async()=> (await window.probe.migration.review('Guest')).jobs.length)
    assert.equal(again,0)
    mark('A2 download and B isolation')
    const isolated=await device(userB)
    assert.deepEqual(await rows(isolated),{items:[],stars:0,days:0,refs:undefined})
    await isolated.context().close()
    pass('Account B isolated')
    const b=await device(userA)
    await wait(b)
    const received=await rows(b)
    assert.ok(received.stars===1&&received.days===1&&received.items.length===2)
    const key=await b.evaluate(async()=>(await window.probe.library.loadLibrary()).items.find(g=>g.category==='Tops').id)
    assert.notEqual(key,top)
    assert.ok(4*key.length+3<=256)
    assert.equal(await b.evaluate(async()=>(await window.probe.library.loadLibrary()).journal[0].outfit.top.id),key)
    pass('Re-import blocked, mapped favorite and snapshot references received by second device')
    await click(a,'Close')
    assert.equal((await overview(b)).bytes,stats.bytes)
    assert.ok(await b.evaluate(async()=>{
      const data=await window.probe.library.loadLibrary()
      return ['top','bottom'].every(k=>data.items.some(g=>g.id===data.favorites[0].ref[k]&&g.id===data.journal[0].outfit[k].id))
    }))
    const conflict=async(local,remote)=>{
      await network(a,false);await change(a,key,local)
      await change(b,key,remote);await wait(b)
      await network(a,true);await wait(a,attention)
      assert.ok((await overview(a)).conflict)
    }
    const choose=(p,choice)=>p.evaluate(async choice=>{
      const {resolution,owner,snapshot}=window.probe
      await resolution.resolveConflict((await snapshot(owner())).state.conflict,choice)
    },choice)
    if(readiness){
      // Metadata editor has no replacement control. Exercise a changed image
      // reference through the same transaction and outbox with seeded bytes.
      const hash=await b.evaluate(async id=>{
        const {library,queue}=window.probe
        const {originalRef}= (await library.loadLibrary()).items.find(i=>i.id===id)
        await library.transaction('readwrite',store=>{
          const read=store.get(id)
          read.onsuccess=()=>{
            const updated={...read.result,processedRef:originalRef,updatedAt:read.result.updatedAt+1}
            store.put(updated)
            queue(store.transaction,'garments',id,updated)
          }
        })
        return originalRef
      },key)
      await wait(b);await sync(a)
      assert.equal(await a.evaluate(async id=>{
        const {library}=window.probe
        const {items,journal}=await library.loadLibrary()
        const top=items.find(i=>i.id===id)
        if(top.processedRef===journal[0].outfit.top.processedRef)throw Error('Snapshot changed')
        return library.imageId(top.preview)
      },key),hash)
      pass('Updated photo hash received, original Journal preview retained')
      await change(b,key,'C3 shirt')
      await wait(b);await sync(a)
      assert.ok((await rows(a)).items.includes('C3 shirt'))
      const usage=p=>p.evaluate(async()=>{
        const {library,history}=window.probe
        const data=await library.loadLibrary()
        return history.insights(data.items,data.journal).usage
      })
      assert.equal(await usage(a),100)
      await a.evaluate(async()=>{
        const {library,history}=window.probe
        const {items,journal}=await library.loadLibrary()
        const get=category=>items.find(i=>i.category===category)
        await library.writeEntry(journal[0],history.snapshot(journal[0].date,{top:get('Tops'),bottom:get('Bottoms')},null,journal[0]))
      })
      await wait(a);await sync(b)
      assert.equal(await b.evaluate(async()=>(await window.probe.library.loadLibrary()).journal[0].outfit.top.name),'C3 shirt')
      pass('Reverse edit, Journal snapshot update and Insights 100%')
      await network(b,false)
      await b.evaluate(async()=>{
        const {library}=window.probe
        const {favorites,journal}=await library.loadLibrary()
        await library.writeFavorite(favorites[0],true)
        await library.writeEntry(journal[0])
      })
      assert.equal(await usage(b),0)
      assert.equal(await usage(a),100)
      await network(b,true);await wait(b);await sync(a)
      assert.equal(await usage(a),0)
      assert.equal((await rows(a)).stars,0)
      const before=writes
      await a.reload();await wait(a);await sync(a);await sync(b)
      assert.equal(writes,before)
      pass('Offline Favorite and Journal removal, recalculation and idempotent reload')
      await conflict('Stale edit',undefined)
      assert.ok((await info(a)).state.conflict.remote.deleted_at)
      await choose(a,'cloud');await wait(a);await sync(b)
      for(const p of [a,b]){
        assert.deepEqual((await rows(p)).items,['Jeans'])
        assert.equal((await overview(p)).pending,0)
      }
      assert.equal(runtime+violations,0)
      if(cloud)assert.deepEqual(cloud.faults,[])
      pass('Tombstone blocks stale edit, explicit cloud choice, both queues empty')
      return
    }
    mark('Defer and detect a concurrent revision')
    await conflict('Local cotton','Cloud linen')
    await show(a);await click(a,'Resolve conflicts')
    await has(a,'Cloud linen');await has(a,'Local cotton')
    await click(a,'Decide later')
    await a.reload();await wait(a,attention)
    await change(b,key,'New cloud revision');await wait(b)
    await assert.rejects(choose(a,'local'),/Cloud changed/)
    assert.equal((await info(a)).state.conflict.remote.payload.data.name,'New cloud revision')
    pass('Responsive comparison, defer, persist both sides and reject changes after review')
    mark('Keep local')
    await choose(a,'local')
    await a.reload();await wait(a);await sync(b)
    assert.ok((await rows(b)).items.includes('Local cotton'))
    pass('Keep local confirmed CAS persists through reload')
    mark('Keep cloud')
    await conflict('Other local','Cloud winner')
    await choose(a,'cloud');await wait(a)
    assert.ok((await rows(a)).items.includes('Cloud winner'))
    assert.equal((await rows(a)).refs,2)
    pass('Keep cloud retains images and Journal')
    mark('Keep both')
    await conflict('Another shirt','Original shirt')
    copy=true
    await choose(a,'both');await wait(a)
    const list=(await rows(a)).items
    assert.ok(list.includes('Another shirt')&&list.includes('Original shirt')&&list.length===3)
    pass('Keep both creates an independent garment and keeps original cloud key')

    await sync(b)
    for(const table of ['favorites','journal','garments']){
      mark(table+' / same-key deletion and explicit recovery')
      if(table==='garments'){
        await conflict('Recover me',undefined)
      }else{
        await a.evaluate(async t=>{
          const {library}=window.probe
          const record=(await library.loadLibrary())[t][0]
          window.oldRecord=record
          if(t==='favorites')await library.writeFavorite(record,true)
          else await library.writeEntry(record)
        },table)
        await wait(a)
        await a.evaluate(async t=>{
          const {library}=window.probe
          if(t==='favorites')await library.writeFavorite(window.oldRecord,false)
          else {
            const {date,outfit}=window.oldRecord
            const items=(await library.loadLibrary()).items
            const get=piece=>items.find(g=>g.id===piece.id)
            await library.writeEntry(undefined,window.probe.history.snapshot(date,{top:get(outfit.top),bottom:get(outfit.bottom)},null))
          }
        },table)
        await wait(a,attention)
      }
      const {job,remote}= (await info(a)).state.conflict
      assert.ok(remote.deleted_at&&!job.restore)
      await assert.rejects(choose(a,'both'))
      await assert.rejects(choose(a,'local'))
      const other=await device(userB)
      await wait(other)
      await assert.rejects(other.evaluate(c=>window.probe.resolution.resolveConflict(c,'restore'),(await info(a)).state.conflict))
      await other.context().close()
      assert.equal(job.table,table)
      if(config)await probes.negative({job,remote})
      mark(table+' / explicit restore')
      await choose(a,'restore');await wait(a);await sync(b)
      const patch=restores.get(table+'/'+job.key)
      assert.ok(patch && patch.restore_version===remote.version && patch.expected_version===remote.version)
      if(config)await probes.replay({job,remote},patch)
      const peer=await rows(b)
      assert.ok(peer.stars===1 && peer.days===1 && peer.refs===2 && peer.items.length===3)
      if(table==='garments')assert.ok(peer.items.includes('Recover me'))
      pass(table+' same key recovery and peer references')
    }
    assert.equal(restores.size,3)
    assert.equal(runtime+violations,0)
    if(cloud)assert.deepEqual(cloud.faults,[])
    pass('Headless workflow complete')
  }finally{await browser.close()}
}

export async function releaseB3(config,runFoundation){
  verifyTarget(config.DWEAR_TEST_URL,readFileSync(new URL('../.env.local',import.meta.url),'utf8'))
  assert.equal(config.DWEAR_TEST_CONFIRM,new URL(config.DWEAR_TEST_URL).hostname)
  await exercise(config,runFoundation)
}
export async function readinessC3(config){
  verifyTarget(config.DWEAR_TEST_URL,readFileSync(new URL('../.env.local',import.meta.url),'utf8'))
  assert.equal(config.DWEAR_TEST_CONFIRM,new URL(config.DWEAR_TEST_URL).hostname)
  await exercise(config,null,true)
}
if(import.meta.main){
  const readiness=process.argv[2]==='--offline-c3'
  assert.deepEqual(process.argv.slice(2),[readiness?'--offline-c3':'--offline'])
  await exercise(null,null,readiness)
  console.log('OFFLINE ONLY. No real SQL, Auth, Storage or RLS result.')
}
