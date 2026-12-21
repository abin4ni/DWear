import { owner } from '../auth/session'
import { cached, mirror, openState, snapshot } from './db'
import { decode, references, verifyPhoto } from './codec'
import { exclusive } from './migrate'
import { head } from './engine'
import { assertActive, notify, slot, type Conflict, type Job } from './queue'
import { ensure, Remote } from './remote'
import type { Garment } from '../data/wardrobe'

export type Choice='cloud'|'local'|'both'|'restore'
export function choices(c:Conflict):Choice[]{
  const {job,remote}=c
  if(!remote||job.table==='images')return []
  const list:Choice[]=['cloud']
  if(remote.deleted_at){
    if(job.value&&['garments','journal','favorites'].includes(job.table))list.push('restore')
  }else{
    list.push('local')
    if(job.table==='garments'&&job.value)list.push('both')
  }
  return list
}

export async function resolveConflict(c:Conflict,choice:Choice){
  const id=owner(), {job,remote}=c
  assertActive(id)
  ensure(choices(c).includes(choice)&&remote?.owner_id===id)
  const {table,key,local,seq}=job
  const index=slot(table,key)
  const prefs:Record<string,string>={}
  await exclusive(id,async()=>{
    const api=new Remote(id)
    const before=await snapshot(id)
    ensure(before.state.conflict?.job.op===job.op&&before.first?.op===job.op&&seq!==undefined)
    const row=await api.get(table,key)
    if(!row||row.version!==remote.version||row.updated_at!==remote.updated_at){
      await openState(id,'readwrite',s=>{
        ensure(s.conflict?.job.op===job.op)
        s.conflict.remote=row??null
      })
      throw Error('Cloud changed. Compare the new version before choosing again.')
    }
    if(choice==='restore'&&row.restore_version!==null)throw Error('Recovery is not enabled on this server. No change sent.')
    const other=row.deleted_at?null:decode(table,row)
    const images=new Map<string,Blob>()
    const takeCloud=choice==='cloud'||choice==='both'
    if(takeCloud&&other)for(const ref of references(other)){
      if(ref.table!=='images')continue
      const blob=await cached(id,ref.key)??await api.image(ref.key)
      await verifyPhoto(ref.key,blob,table==='journal'||(other.value as Garment).processedRef===ref.key)
      images.set(ref.key,blob)
    }
    await openState(id,'readwrite',(s,tx,abort)=>{
      ensure(s.conflict?.job.op===job.op&&s.conflict.remote?.version===row.version)
      const out=tx.objectStore('outbox')
      const pending=out.getAll()
      pending.onsuccess=()=>{
        try{
          const later=pending.result.some((j:Job)=>j.seq!>seq&&j.table===table&&j.key===key)
          if(pending.result[0]?.op!==job.op)return abort('Queue changed. Review again.')
          const log=tx.objectStore('sync')
          log.add({choice,conflict:c},'decision/'+crypto.randomUUID())
          s.heads[index]=head(row,local)
          delete s.conflict
          s.failures=s.retryAt=0
          if(takeCloud){
            out.delete(seq)
            const next=pending.result.find((j:Job)=>j.seq!>seq&&j.table===table&&j.key===key)
            if(next)out.put({...next,recheck:true})
            if(s.migration&&job.batch===s.migration.id){
              s.migration.done++
              delete s.migration.inFlight
            }
            for(const [hash,blob] of images)tx.objectStore('images').put(blob,hash)
            if(!later){
              if(table==='preferences'){
                const value=other?(other.value as {value:string}).value:''
                s.prefs[local]=prefs[local]=value
              }else if(other)tx.objectStore(table).put(other.value)
              else tx.objectStore(table).delete(local)
            }
            if(choice==='both'){
              const copy={...job.value as Garment,id:crypto.randomUUID()}
              tx.objectStore('garments').add(copy)
              out.add({table,local:copy.id,key:copy.id,value:copy,op:crypto.randomUUID()})
            }
          }else{
            // A new decision authorizes one precise CAS. Ordinary retries cannot grant recovery.
            out.put({...job,recheck:false,op:crypto.randomUUID(),restore:choice==='restore'?row.version:undefined})
          }
          log.put(s,'state')
        }catch{abort('Decision not saved. Review again.')}
      }
    })
  })
  assertActive(id)
  mirror(prefs,true)
  notify()
}
