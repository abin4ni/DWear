import { cached, mirror, openState, snapshot } from './db'
import { decode, fields, references, verifyPhoto } from './codec'
import { Remote, SyncFault, ensure, type Row } from './remote'
import { assertActive, slot, tables, type Job, type Meta, type Table } from './queue'
import type { Garment } from '../data/wardrobe'

export function head(row:Row,local:string){
  return {version:row.version,updated:row.updated_at,dead:!!row.deleted_at,local}
}

async function conflict(id:string,job:Job,remote?:Row):Promise<never>{
  await openState(id,'readwrite',state=>{
    state.conflict??={job,remote:remote??null,base:state.heads[slot(job.table,job.key)]}
  })
  throw new SyncFault('attention')
}

async function push(api:Remote,job:Job,state:Meta){
  const {id}=api
  const {table,key,local,value}=job
  const index=slot(table,key)
  const base=state.heads[index]
  if(job.recheck)return conflict(id,job,await api.get(table,key))
  if(job.restore && (!base?.dead||job.restore!==base.version))return conflict(id,job,await api.get(table,key))
  if((base?.dead && (!job.restore||job.restore!==base.version)) || (!base&&!value))return conflict(id,job,await api.get(table,key))
  for(const ref of references(job)){
    const parent=state.heads[slot(ref.table,ref.key)]
    ensure(parent && !(ref.table==='images'&&parent.dead))
  }
  let row:Row|undefined, bytes=0
  if(table==='images'){
    const blob=await cached(id,key)
    ensure(blob)
    bytes=blob.size
    await verifyPhoto(key,blob)
    row=await api.get(table,key)
    if(row?.deleted_at)return conflict(id,job,row)
    if(row)decode('images',row)
    else {
      try{await api.image(key,blob)}
      catch(e){if(!(e instanceof SyncFault&&e.kind==='race'))throw e}
    }
    // A duplicate path alone cannot prove byte equality.
    await verifyPhoto(key,await api.image(key))
  }
  if(!row){
    try {
      row=await api.write(table,key,base?.version??0,{...fields(job),...(job.restore?{restore_version:job.restore}:{})})
    } catch(e){
      if(job.restore&&e instanceof SyncFault&&e.kind==='attention')return conflict(id,job,await api.get(table,key))
      if(!(e instanceof SyncFault&&e.kind==='race'))throw e
      row=await api.get(table,key)
      if(!row)return conflict(id,job)
      // A lost response is acknowledged only for the same operation. A delete
      // clears payload on the server, so require exactly the next dead version.
      const replay=row.version===(base?.version??0)+1 &&
        (value ? !row.deleted_at&&row.payload?.op===job.op : !!row.deleted_at)
      if(table==='images'&&!row.deleted_at)decode(table,row)
      else if(!replay)return conflict(id,job,row)
    }
  }
  const saved=row
  ensure(saved.record_key===key && !!saved.deleted_at===!value)
  if(value)decode(table,saved)
  await openState(id,'readwrite',(meta,tx)=>{
    ensure(!meta.legacy&&!meta.conflict)
    const out=tx.objectStore('outbox')
    ensure(job.seq!==undefined)
    out.delete(job.seq)
    if(bytes)(meta.sizes??={})[key]=bytes
    meta.heads[index]=head(saved,local)
    if(meta.migration && job.batch===meta.migration.id){
      meta.migration.done++
      delete meta.migration.inFlight
      delete meta.migration.failure
    }
  })
}

async function pull(api:Remote,state:Meta){
  const {id}=api
  const heads=structuredClone(state.heads)
  const updates:Job[]=[]
  const photos=new Map<string,Blob>()
  const observed=new Set<string>()
  for(const table of tables){
    const page=await api.manifest(table)
    for(const [key,entry] of page){
      const index=slot(table,key)
      const prev=heads[index]
      observed.add(index)
      if(prev?.version===entry.version){
        ensure(prev.dead===!!entry.deleted_at && prev.updated===entry.updated_at)
        continue
      }
      ensure(!prev || entry.version>prev.version)
      if(entry.deleted_at){
        heads[index]=head(entry,prev?.local??key)
        if(prev)updates.push({table,key,local:prev.local,value:null,op:''})
        continue
      }
      const row=await api.get(table,key)
      if(!row||row.version!==entry.version||row.deleted_at)throw new SyncFault('retry')
      const job=decode(table,row)
      heads[index]=head(row,job.local)
      updates.push(job)
    }
  }
  // No hard deletes in B.1. A missing previously seen row cannot be
  // interpreted as deletion (including incomplete visibility after auth loss).
  for(const index in state.heads)ensure(observed.has(index))
  for(const job of updates){
    if(!job.value)continue
    for(const ref of references(job)){
      const parent=heads[slot(ref.table,ref.key)]
      if(!parent)throw new SyncFault('retry')
      if(ref.table==='images'){
        ensure(!parent.dead)
        const blob=photos.get(ref.key)??await cached(id,ref.key)??await api.image(ref.key)
        const display=job.table==='journal'||ref.key===(job.value as Garment).processedRef
        await verifyPhoto(ref.key,blob,display)
        photos.set(ref.key,blob)
      }
    }
  }
  const prefs:Record<string,string>={}
  let deferred=false
  await openState(id,'readwrite',(meta,tx,abort)=>{
    const count=tx.objectStore('outbox').count()
    count.onsuccess=()=>{
      if(count.result||meta.legacy||meta.conflict){deferred=true;return}
      try{assertActive(id)}catch{return abort('Inactive session')}
      const images=tx.objectStore('images')
      for(const [key,blob] of photos)images.put(blob,key)
      for(const {table,local,value} of updates){
        if(table==='images')continue
        if(table==='preferences'){
          prefs[local]=value ? (value as {value:string}).value : ''
          continue
        }
        const store=tx.objectStore(table)
        if(table==='journal'){
          const current=store.get(local)
          current.onsuccess=()=>{
            if(current.result?.source==='demo')abort('Existing demo record needs review.')
          }
        }
        if(value)store.put(value)
        else store.delete(local)
      }
      const store=tx.objectStore('sync')
      store.delete(IDBKeyRange.bound('hold/','hold/\uffff'))
      if(meta.migration)meta.migration={...meta.migration,finished:true,failure:undefined}
      const sizes={...meta.sizes}
      for(const [key,blob] of photos)sizes[key]=blob.size
      store.put({...meta,heads,sizes,prefs:{...meta.prefs,...prefs},last:Date.now(),failures:0,retryAt:0},'state')
    }
  })
  assertActive(id)
  if(!deferred&&updates.length)mirror(prefs,true)
  return !deferred
}

export async function synchronize(api:Remote){
  for(;;){
    const {state,first}=await snapshot(api.id)
    if(state.legacy||state.conflict||state.migration?.paused)throw new SyncFault('attention')
    if(first){
      if(first.batch)await openState(api.id,'readwrite',meta=>{
        ensure(meta.migration&&!meta.migration.paused&&meta.migration.id===first.batch)
        meta.migration.inFlight=first.op
      })
      await push(api,first,state)
    }
    else if(await pull(api,state))return
  }
}
