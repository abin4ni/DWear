import { owner, sessionSignal, syncEnabled, queueEnabled } from '../auth/session'
import type { Entry, Favorite } from '../data/history'
import type { Garment } from '../data/wardrobe'

export const tables = ['images','garments','favorites','journal','preferences'] as const
export type Table = typeof tables[number]
export type Value = Garment | Favorite | Entry | {value:string} | {hash:string}
export type Migration={id:string;source:string;total:number;done:number;paused:boolean;finished?:boolean;failure?:string;inFlight?:string}
export type Conflict={job:Job;remote:import('./remote').Row|null;base?:Head}
export type Job = { batch?:string; recheck?:boolean; restore?:number; table:Table; key:string; local:string; value:Value|null; op:string; seq?:number }
export type Head = { version:number; updated:string; dead:boolean; local:string }
export type Meta = {
  heads:Record<string,Head>; prefs:Record<string,string>; legacy?:boolean; conflict?:Conflict; migration?:Migration; sizes?:Record<string,number>; imported?:string[]
  last?:number; failures?:number; retryAt?:number
}
export const emptyMeta=():Meta=>({heads:{},prefs:{}})
export const slot=(table:Table,key:string)=>table+'/'+key
export const wake='dwear:queued'
export const refresh='dwear:pull'
export const prefKeys=['dwear.collection','dwear.weather.v1']
export const notify=()=>window.dispatchEvent(new Event(wake))

export function assertActive(id:string){
  if(!syncEnabled()||sessionSignal.aborted||owner()!==id)throw new Error('Inactive session')
}

// Add to the same IDB transaction as the edit. The FIFO never rewrites an
// earlier job, even when a new edit arrives while its predecessor is in flight.
export function queue(tx:IDBTransaction,table:Table,local:string,value:Value|null, key=local){
  if(!queueEnabled()||!tx.objectStoreNames.contains('outbox'))return
  if(sessionSignal.aborted)throw new Error('Inactive session')
  const job:Job={table,key,local,value,op:crypto.randomUUID()}
  tx.objectStore('outbox').add(job)
  tx.addEventListener('complete',notify)
}
export function favoriteId(row:Favorite){
  const {top,bottom,outerwear,shoes}=row.ref
  return [top,bottom,outerwear||'',shoes||''].join('.')
}
export function trackFavorite(tx:IDBTransaction,row:Favorite,remove:boolean){
  if(row.source==='personal')queue(tx,'favorites',row.key,remove?null:row,favoriteId(row))
}
export function trackEntry(tx:IDBTransaction,previous?:Entry,next?:Entry){
  if(next?.source==='personal')queue(tx,'journal',next.date,next)
  else if(previous?.source==='personal')queue(tx,'journal',previous.date,null)
}
