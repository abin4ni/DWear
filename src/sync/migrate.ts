import { owner, sessionSignal, syncEnabled } from '../auth/session'
import { readData, validateGarment, type Data } from '../data/backup'
import { favoriteKey, piecesOf, parts } from '../data/history'
import { imageId } from '../data/storage'
import { validSettings } from '../weather/useWeather'
import { assertActive, mirror, openState, snapshot } from './db'
import { favoriteId, notify, prefKeys, slot, tables, type Job, type Meta } from './queue'
import { verifyPhoto, references, decode } from './codec'
import { Remote } from './remote'

const sum=(a:Blob[])=>a.reduce((s,b)=>s+b.size,0)
export const capacity=(n:number)=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KiB':(n/1048576).toFixed(2)+' MiB'
export function compareData(a:Data,b:Data){
  const matches=(data:Data)=>new Map([
    ...data.garments.map(g=>['g/'+g.id,g] as const),
    ...data.favorites.map(g=>['f/'+g.key,g] as const),
    ...data.journal.map(g=>['j/'+g.date,g] as const),
    ...prefKeys.filter(k=>data.preferences[k]).map(k=>['p/'+k,data.preferences[k]] as const)
  ] as [string,unknown][])
  const dest=matches(b)
  let duplicates=0,conflicts=0
  for(const [key,v] of matches(a))if(dest.has(key)){
    if(equal(v,dest.get(key)))duplicates++
    else conflicts++
  }
  return {duplicates,conflicts,bytes:sum([...a.blobs.values()]),extra:sum([...a.blobs].filter(([k])=>!b.blobs.has(k)).map(([,b])=>b))}
}
function equal(a:unknown,b:unknown){
  const stable=(v:unknown)=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?
    Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))):x)
  return stable(a)===stable(b)
}
export async function overview(){
  const id=owner(), data=await readData()
  let pending=0,meta:Meta|undefined
  if(id!=='guest')await openState(id,'readonly',(s,tx)=>{
    meta=s
    const count=tx.objectStore('outbox').count()
    count.onsuccess=()=>{pending=count.result}
  })
  const guest=id!=='guest'?await readData(true):undefined
  const sizes=(meta as Meta|undefined)?.sizes??{}
  const heads=(meta as Meta|undefined)?.heads??{}
  const known=Object.keys(heads).filter(k=>k.startsWith('images/')&&!heads[k].dead)
  const amounts:(number|undefined)[]=known.map(k=>sizes[k.slice(7)]??data.blobs.get(k.slice(7))?.size)
  return {data,meta:meta as Meta|undefined,pending,guest:guest?guest.garments.length+guest.favorites.length+guest.journal.length:0,
    bytes:sum([...data.blobs.values()]),cloud:amounts.reduce<number>((n,b)=>n+(b??0),0),partial:amounts.includes(undefined)}
}
const stamp=(d:Data)=>JSON.stringify([d.garments,d.favorites,d.journal,...prefKeys.map(k=>d.preferences[k])])
export async function review(source:'Guest'|'Account'){
  const id=owner()
  assertActive(id)
  const target=await readData()
  const guest=source==='Guest'
  const input=guest?await readData(true):target
  const {state}=await snapshot(id)
  if(guest&&state.legacy&&syncEnabled())throw Error('Review this account first.')
  const batch=crypto.randomUUID()
  const mapping=new Map<string,string>()
  const original=new Set<string>(),processed=new Set<string>()
  const prefs:Record<string,string>={}
  const jobs:Job[]=[], photos=new Map<string,Blob>()
  let duplicates=0, conflicts=0, skipped=0, extra=0
  const records=new Set(state.imported)
  const remote=import.meta.env.MODE==='sync-test'&&syncEnabled()?new Remote(id):undefined
  const existing=new Map<string,unknown>()
  for(const row of target.garments)existing.set(slot('garments',row.id),row)
  for(const row of target.favorites)existing.set(slot('favorites',favoriteId(row)),row)
  for(const row of target.journal)existing.set(slot('journal',row.date),row)
  for(const k of prefKeys)if(target.preferences[k])existing.set(slot('preferences',k),{value:target.preferences[k]})
  const ids=new Set([...input.garments.map(g=>g.id),...input.journal.flatMap(e=>piecesOf(e.outfit).map(g=>g.id)),
    ...input.favorites.flatMap(f=>Object.values(f.ref).filter(Boolean))])
  for(const old of ids)mapping.set(old,guest?'guest_'+(await imageId(new Blob([id+'|'+old]))).slice(0,32):old)
  const remap=(key:string)=>mapping.get(key)!
  // Four mapped IDs plus delimiters must stay within B.1's 256-character record_key.
  const queue=(table:Job['table'],key:string,value:Job['value'],local=key)=>{
    if(key.length>256)throw Error('A record key is too long. No data changed.')
    const index=slot(table,key)
    if(guest&&(existing.has(index)||records.has(index))){
      if(existing.has(index)&&!equal(existing.get(index),value))skipped++
      else duplicates++
      return false
    }
    jobs.push({table,key,value,local,op:crypto.randomUUID(),batch})
    return true
  }
  for(const g of input.garments){
    validateGarment(g,false)
    original.add(g.originalRef);processed.add(g.processedRef)
    const key=remap(g.id)
    queue('garments',key,{...g,id:key})
  }
  for(const f of input.favorites.filter(r=>r.source==='personal')){
    const ref={...f.ref}
    for(const k of parts)if(ref[k])ref[k]=remap(ref[k]!)
    const v={...f,ref,key:favoriteKey('personal',ref)}
    queue('favorites',favoriteId(v),v,v.key)
  }
  for(const e of input.journal.filter(r=>r.source==='personal')){
    const v=structuredClone(e)
    for(const p of piecesOf(v.outfit)){p.id=remap(p.id);processed.add(p.processedRef)}
    queue('journal',v.date,v)
  }
  for(const k of prefKeys){
    const value=input.preferences[k]
    if(!value)continue
    if(k===prefKeys[0]?!['demo','personal'].includes(value):!validSettings(JSON.parse(value)))throw Error('Invalid preferences.')
    if(queue('preferences',k,{value}))prefs[k]=value
  }
  // A historical item may no longer exist. Never fabricate a live garment to satisfy an FK.
  const known=new Set(target.garments.map(g=>g.id))
  for(const j of jobs)if(j.table==='garments')known.add(j.key)
  const historical:Meta['heads']={}
  for(const j of [...jobs]){
    for(const ref of references(j)){
      if(ref.table!=='garments'||known.has(ref.key))continue
      const row=await remote?.get('garments',ref.key)
      if(row?.deleted_at){
        historical[slot('garments',ref.key)]={local:ref.key,dead:true,version:row.version,updated:row.updated_at}
        continue
      }
      if(remote){
        jobs.splice(jobs.indexOf(j),1);skipped++;break
      }
    }
  }
  for(const j of [...jobs])for(const ref of references(j)){
    if(ref.table!=='images'||photos.has(ref.key))continue
    const b=input.blobs.get(ref.key)
    if(!b)throw Error('Missing image. Originals were kept.')
    await verifyPhoto(ref.key,b,processed.has(ref.key))
    photos.set(ref.key,b)
    if(!remote?!target.blobs.has(ref.key):!state.heads[slot('images',ref.key)])extra+=b.size
    queue('images',ref.key,{hash:ref.key})
  }
  const matching:Meta['heads']={}
  if(!guest)Object.assign(prefs,Object.fromEntries(prefKeys.map(k=>[k,input.preferences[k]??''])))
  if(remote&&!guest){
    for(const j of [...jobs]){
      const row=await remote.get(j.table,j.key)
      if(!row)continue
      if(j.table==='images'&&!row.deleted_at){extra-=state.heads[slot('images',j.key)]?0:photos.get(j.key)!.size;continue}
      if(!row.deleted_at&&equal(decode(j.table,row).value,j.value)){
        matching[slot(j.table,j.key)]={version:row.version,updated:row.updated_at,local:j.local,dead:false}
        duplicates++
        jobs.splice(jobs.indexOf(j),1)
      }else conflicts++
    }
  }
  jobs.sort((a,b)=>tables.indexOf(a.table)-tables.indexOf(b.table))
  assertActive(id)
  return {id,batch,source,target,input,mapping,jobs,photos,prefs,matching,historical,duplicates,conflicts,skipped,extra,
    originals:original.size,processed:processed.size,guest,cloud:!!remote,signature:stamp(target)}
}
export type Plan=Awaited<ReturnType<typeof review>>

export function exclusive<T>(id:string,fn:()=>Promise<T>){
  assertActive(id)
  return navigator.locks.request('dwear-sync:'+id,{signal:sessionSignal},fn)
}

export async function commitImport(p:Plan,confirmed:boolean){
  const {id,batch,jobs,guest}=p
  if(!confirmed||syncEnabled()!==p.cloud)throw Error('Confirm the destination.')
  await exclusive(id,async()=>{
    if((guest&&stamp(await readData(true))!==stamp(p.input))||stamp(await readData())!==p.signature)throw Error('Collection changed. Review again.')
    await openState(id,'readwrite',(s,tx,abort)=>{
      if(s.conflict||(s.migration&&!s.migration.finished)||(!guest&&!s.legacy)||guest&&p.cloud&&s.legacy)
        throw Error('Review required')
      const log=tx.objectStore('sync'),out=tx.objectStore('outbox')
      const earlier=out.getAll()
      const checks=(['garments','favorites','journal'] as const).map(k=>tx.objectStore(k).getAll())
      checks[2].onsuccess=()=>{
        try{
          assertActive(id)
          if(earlier.result.length&&guest)return abort('Finish pending changes first.')
          if(JSON.stringify(checks.map(r=>r.result))!==JSON.stringify([p.target.garments,p.target.favorites,p.target.journal]))
            return abort('Collection changed. Review again.')
          if(p.cloud&&guest&&s.legacy)return abort('Review this account first.')
          log.add({before:p.target,previous:s,queue:earlier.result,mapping:p.mapping,jobs,source:p.source},'recovery/'+batch)
          const next=structuredClone(s)
          if(!guest){
            next.heads={...p.matching,...p.historical}
            out.clear()
            next.legacy=false
            next.prefs={}
          }
          const imported=new Set(next.imported)
          for(const [key,blob] of p.photos)tx.objectStore('images').put(blob,key)
          for(const j of jobs){
            if(guest&&j.table!=='images'&&j.table!=='preferences')tx.objectStore(j.table).add(j.value)
            if(guest&&j.table!=='images')imported.add(slot(j.table,j.key))
            if(p.cloud)out.add(j)
          }
          next.imported=[...imported]
          next.failures=next.retryAt=0
          next.prefs={...next.prefs,...p.prefs}
          next.migration={id:batch,source:p.source,total:jobs.length,done:p.cloud?0:jobs.length,paused:false,finished:!p.cloud}
          log.put(next,'state')
        }catch{abort('Import rolled back. Review the source again.')}
      }
    })
  })
  assertActive(id)
  mirror(p.prefs,true)
  if(p.cloud)notify()
}
export async function pauseImport(batch:string,paused:boolean){
  await openState(owner(),'readwrite',s=>{
    if(s.migration?.id!==batch||s.migration.finished)throw Error('Import changed')
    s.migration.paused=paused
    s.failures=s.retryAt=0
  })
  notify()
}
