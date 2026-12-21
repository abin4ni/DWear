import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'

export async function management({device,pass,wait,info,click,shot,add,change,rows,sync,network,cloud,userA,userB,base,attention}){
  const show=async p=>{await click(p,'Menu');await click(p,'Data & Storage')}
  const has=(p,v)=>p.getByText(v,{exact:false}).first().waitFor({timeout:5000})
  const overview=p=>p.evaluate(async()=>{
    const {guest,meta,cloud,pending,bytes}=await window.probe.migration.overview()
    return {guest,cloud,pending,bytes,conflict:!!meta?.conflict,m:meta?.migration}
  })
  const views=[['desktop',1440,900],['ipad-landscape',1180,820],['ipad-portrait',820,1180],['iphone',390,844]]
  const shots=async(p,k)=>{
    for(const [label,width,height] of views){
      await p.setViewportSize({width,height})
      await shot(p,label+'-'+k)
    }
    await p.setViewportSize({width:1440,height:900})
  }
  const a=await device(userA)
  await wait(a)
  const guest=await a.context().newPage()
  await guest.goto(base+'?guest')
  await guest.waitForFunction(()=>window.probe?.owner()==='guest')
  const top=await add(guest,'Cotton shirt')
  const bottom=await add(guest,'Jeans','Bottoms','denim')
  await guest.evaluate(async({top,bottom})=>{
    const {library,history,ids}=window.probe
    const items=(await library.loadLibrary()).items
    const outfit={top:items.find(g=>g.id===top),bottom:items.find(g=>g.id===bottom)}
    const ref=ids(outfit),date='2026-12-21'
    await library.writeFavorite({date,source:'personal',ref,key:history.favoriteKey('personal',ref)},false)
    await library.writeEntry(undefined,history.snapshot(date,outfit,null))
    localStorage.setItem('dwear.collection','personal')
  },{top,bottom})
  await show(guest);await has(guest,'Local image cache')
  assert.equal(await guest.getByText('Review import').count(),0)
  await shot(guest,'guest-data')
  assert.equal((await overview(a)).guest,4)
  await show(a);await has(a,'Guest collection found')
  await click(a,'Review import');await has(a,'Original / processed')
  assert.ok(await a.getByRole('button',{name:'Import collection'}).isDisabled())
  await shot(a,'import-review')
  await click(a,'Cancel')
  assert.equal(cloud.posts,0)
  pass('Guest detected, no automatic upload, Guest controls isolated and consent required')
  await network(a,false)
  await click(a,'Review import')
  await a.getByRole('checkbox').check({timeout:5000})
  await click(a,'Import collection')
  await has(a,'Import in progress')
  const m=(await overview(a)).m
  assert.equal(m.total,(await overview(a)).pending)
  await shot(a,'import-progress')
  await click(a,'Cancel remaining')
  await has(a,'Import paused')
  await a.reload();await wait(a,attention)
  assert.equal((await overview(a)).m.id,m.id)
  assert.equal((await rows(guest)).items.length,2)
  assert.equal(cloud.posts,0)
  pass('Offline import persists manifest, pause across reload keeps guest and queued work')
  cloud.failUpload=4
  await show(a);await click(a,'Resume import')
  await a.waitForFunction(()=>document.body.innerText.includes('Import needs attention'),null,{timeout:16000})
  await wait(a,attention)
  await shot(a,'import-failure')
  assert.ok((await overview(a)).pending)
  await click(a,'Sync now')
  await wait(a)
  await has(a,'Import complete')
  await wait(a)
  await shot(a,'import-success')
  await shots(a,'management')
  const stats=await overview(a)
  assert.equal(stats.pending,0)
  assert.equal(stats.cloud,stats.bytes)
  assert.equal(cloud.blobs.size,3)
  assert.equal(stats.cloud,[...cloud.blobs.values()].reduce((s,r)=>s+r.body.length,0))
  pass('Interrupted uploads resume, accurate pending count and three deduplicated images')
  const again=await a.evaluate(async()=> (await window.probe.migration.review('Guest')).jobs.length)
  assert.equal(again,0)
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
  await conflict('Local cotton','Cloud linen')
  await show(a);await click(a,'Resolve conflicts')
  await has(a,'Cloud linen');await has(a,'Local cotton')
  await shots(a,'comparison')
  await click(a,'Decide later')
  await a.reload();await wait(a,attention)
  await change(b,key,'New cloud revision');await wait(b)
  await assert.rejects(choose(a,'local'),/Cloud changed/)
  assert.equal((await info(a)).state.conflict.remote.payload.data.name,'New cloud revision')
  pass('Responsive comparison, defer, persist both sides and reject changes after review')
  await choose(a,'local')
  await a.reload();await wait(a);await sync(b)
  assert.ok((await rows(b)).items.includes('Local cotton'))
  pass('Keep local confirmed CAS persists through reload')
  await conflict('Other local','Cloud winner')
  await choose(a,'cloud');await wait(a)
  assert.ok((await rows(a)).items.includes('Cloud winner'))
  assert.equal((await rows(a)).refs,2)
  pass('Keep cloud retains images and Journal')
  await conflict('Another shirt','Original shirt')
  await choose(a,'both');await wait(a)
  const list=(await rows(a)).items
  assert.ok(list.includes('Another shirt')&&list.includes('Original shirt')&&list.length===3)
  pass('Keep both creates an independent garment and keeps original cloud key')

  for(const table of ['favorites','journal']){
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
    const {job,remote}= (await info(a)).state.conflict
    assert.ok(remote.deleted_at&&!job.restore)
    await assert.rejects(choose(a,'both'))
    await assert.rejects(choose(a,'local'))
    const other=await device(userB)
    await wait(other)
    await assert.rejects(other.evaluate(c=>window.probe.resolution.resolveConflict(c,'restore'),(await info(a)).state.conflict))
    await other.context().close()
    const k=userA+'/'+table+'/'+job.key
    const deleted=cloud.rows.get(k)
    assert.equal(deleted.version,remote.version)
    delete deleted.restore_version
    await assert.rejects(choose(a,'restore'),/Recovery is not enabled/)
    assert.equal(cloud.rows.get(k).version,remote.version)
    deleted.restore_version=null
    const rejected=await cloud.route(userA)({method:()=>'PATCH',postDataJSON:()=>({expected_version:remote.version,restore_version:remote.version-1})},'/rest/v1/dwear_'+table,
      new URLSearchParams({owner_id:'eq.'+userA,record_key:'eq.'+job.key,version:'eq.'+remote.version}))
    assert.equal(rejected.status,409)
    cloud.expected-- // in-memory API probe, intentionally outside browser HTTP accounting
    await choose(a,'restore');await wait(a);await sync(b)
    assert.equal(cloud.rows.get(k).version,remote.version+1)
    assert.equal(cloud.rows.get(k).deleted_at,null)
    assert.equal((await rows(b))[table==='journal'?'days':'stars'],1)
    pass(table+' same key recovery, stale and cross-owner refusal, peer sees explicit restore only')
  }
  const originalPoint=await a.evaluate(async()=>{
    const {backup,migration}=window.probe
    const batch=(await migration.overview()).meta.migration.id
    const data=await backup.inspectBackup(await backup.exportBackup(()=>{},batch),()=>{})
    return data.garments.length
  })
  assert.equal(originalPoint,0)
  pass('Verified owner-bound pre-import backup survives reload')

  await network(a,false)
  await a.evaluate(()=>window.probe.savePreference('dwear.collection','demo'))
  await b.evaluate(()=>window.probe.savePreference('dwear.collection','demo'))
  await wait(b)
  await b.evaluate(()=>window.probe.savePreference('dwear.collection','personal'))
  await wait(b)
  await network(a,true);await wait(a,attention)
  assert.equal((await info(a)).state.conflict.job.table,'preferences')
  await assert.rejects(choose(a,'both'))
  await choose(a,'cloud');await wait(a)
  assert.equal((await info(a)).state.prefs['dwear.collection'],'personal')
  pass('Preference conflict keeps cloud with no Keep both')

  const switcher=await device(randomUUID(),true)
  await wait(switcher,'Offline · Saved locally')
  const source=await switcher.context().newPage()
  await source.goto(base+'?guest')
  await source.waitForFunction(()=>window.probe?.owner()==='guest')
  await add(source,'Reserved for Guest')
  const prior=cloud.posts
  await switcher.evaluate(async()=>{
    const m=window.probe.migration
    await m.commitImport(await m.review('Guest'),true)
  })
  assert.ok((await overview(switcher)).pending)
  await click(switcher,'Menu');await click(switcher,'Sign out')
  await switcher.waitForFunction(()=>window.probe?.owner()==='guest')
  await network(switcher,true)
  assert.equal((await overview(switcher)).pending,0)
  assert.equal(cloud.posts,prior)
  assert.equal((await rows(switcher)).items.length,1)
  pass('Signing out with a pending migration isolates the account queue from Guest')
  const outsider=await device(userB)
  await wait(outsider)
  assert.equal((await rows(outsider)).items.length,0)
  assert.equal((await overview(outsider)).pending,0)
  pass('Another owner cannot see imported items or pending changes')

  const before=cloud.posts
  await a.evaluate(async()=>{
    const {backup}=window.probe
    await backup.restoreBackup(await backup.inspectBackup(await backup.exportBackup(()=>{}),()=>{}))
  })
  await a.reload();await wait(a,attention)
  assert.equal(cloud.posts,before)
  await a.evaluate(async()=>{
    const m=window.probe.migration
    await m.commitImport(await m.review('Account'),true)
  })
  await wait(a)
  assert.equal(cloud.posts,before)
  pass('Restored account remains held until reviewed, identical rows not overwritten')
  const legacy=await device(randomUUID())
  await wait(legacy)
  await legacy.evaluate(async()=>{
    const {library}=window.probe
    await library.transaction('readwrite',items=>{
      const state=items.transaction.objectStore('sync')
      const r=state.get('state')
      r.onsuccess=()=>state.put({...r.result,legacy:true},'state')
    })
  })
  await add(legacy,'Older coat')
  await wait(legacy,attention)
  const oldPosts=cloud.posts
  await legacy.evaluate(async()=>{
    const m=window.probe.migration
    await m.commitImport(await m.review('Account'),true)
  })
  await wait(legacy)
  assert.equal(cloud.posts-oldPosts,3)
  pass('Legacy hold reconciles local garment once after consent')
  const sql=await readFile('docs/security/20261221000200_restore.draft.sql','utf8')
  for(const guard of ['auth.uid() is distinct from old.owner_id','new.expected_version is distinct from old.version',
    'requested is distinct from old.version','old.deleted_at is not null','security invoker'])assert.ok(sql.includes(guard))
  assert.doesNotMatch(sql,/security definer|disable row level|create policy/i)
  pass('Static recovery SQL guards, no remote execution')
}
