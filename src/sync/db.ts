import { sessionSignal, owner, scoped, syncEnabled } from '../auth/session'
import { transaction } from '../data/storage'
import { queue, refresh, type Job, type Meta } from './queue'

export function assertActive(id:string){
  if(id==='guest'||owner()!==id||sessionSignal.aborted)throw Error('Inactive account')
}
export function openState(id:string, mode:IDBTransactionMode, edit:(state:Meta, tx:IDBTransaction, abort:(s:string)=>void)=>void){
  assertActive(id)
  return transaction(mode, (items,_,abort)=>{
    const tx=items.transaction
    const store=tx.objectStore('sync')
    const read=store.get('state')
    read.onsuccess=()=>{
      try {
        assertActive(id)
        const state:Meta=read.result
        edit(state,tx,abort)
        if(mode==='readwrite')store.put(state,'state')
      }catch{abort('Sync transaction stopped.')}
    }
  })
}

export async function snapshot(id:string){
  let state!:Meta, first:Job|undefined
  await openState(id,'readonly',(meta,tx)=>{
    state=meta
    const job=tx.objectStore('outbox').openCursor()
    job.onsuccess=()=>{first=job.result?.value}
  })
  return {state,first}
}

export async function cached(id:string,key:string){
  let blob:Blob|undefined
  await openState(id,'readonly',(_,tx)=>{
    const read=tx.objectStore('images').get(key)
    const hold=tx.objectStore('sync').get('hold/'+key)
    hold.onsuccess=()=>{blob=read.result??hold.result}
  })
  return blob
}

export async function savePreference(key:string,value:string){
  if(!syncEnabled())return
  await openState(owner(),'readwrite',(state,tx)=>{
    if(state.prefs[key]===value)return
    state.prefs[key]=value
    queue(tx,'preferences',key,{value})
  })
  if(syncEnabled())localStorage.setItem(scoped(key),value)
}
export function mirror(prefs:Record<string,string>,update:boolean){
  for(const [key,value] of Object.entries(prefs)){
    if(value==='')localStorage.removeItem(scoped(key))
    else localStorage.setItem(scoped(key),value)
  }
  if(update)window.dispatchEvent(new Event(refresh))
}
