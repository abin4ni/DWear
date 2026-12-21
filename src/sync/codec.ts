import { verifyImage, validateGarment } from '../data/backup'
import { favoriteKey, parts, piecesOf, type Entry, type Favorite } from '../data/history'
import { ids, type Garment } from '../data/wardrobe'
import { validSettings } from '../weather/useWeather'
import { favoriteId, prefKeys, type Job, type Table } from './queue'
import { ensure, type Row } from './remote'

export async function verifyPhoto(hash:string,blob:Blob,display=false){
  const allowed=['image/jpeg','image/png','image/webp','image/heic','image/heif']
  ensure(blob instanceof Blob && blob.size>0 && blob.size<=26214400 && allowed.includes(blob.type))
  const h=String.fromCharCode(...new Uint8Array(await blob.slice(0,16).arrayBuffer()))
  const kind=h.startsWith('\x89PNG')?'image/png':h.startsWith('\xff\xd8\xff')?'image/jpeg':
    h.startsWith('RIFF')?'image/webp':h.slice(4,8)==='ftyp'?'image/hei':''
  ensure(kind && blob.type.startsWith(kind) && !(display&&kind==='image/hei'))
  await verifyImage(hash,blob,display)
}

export function fields(job:Job) {
  const {value,table}=job
  if(!value)return {request_delete:true}
  const data:Record<string,unknown>={payload:{format:1,op:job.op,data:value}}
  if(table==='garments'){
    const g=value as Garment
    data.original_image=g.originalRef
    data.processed_image=g.processedRef
  }
  if(table==='journal'||table==='favorites'){
    const ref=table==='journal'?ids((value as Entry).outfit):(value as Favorite).ref
    for(const part of parts){
      data[part+'_key']=ref[part]??null
      if(table==='journal')data[part+'_image']=(value as Entry).outfit[part]?.processedRef??null
    }
  }
  return data
}
export function references(job:Job){
  const cols=fields(job)
  return Object.entries(cols).filter(([key,v])=>key!=='payload'&&typeof v==='string')
    .map(([key,v])=>({table:key.endsWith('_key')?'garments' as const:'images' as const,key:String(v)}))
}
function date(value:string){
  return /^\d{4}-\d{2}-\d{2}$/.test(value)&&new Date(value+'T00:00Z').toISOString().startsWith(value)
}
export function decode(table:Table,row:Row):Job{
  const key=row.record_key
  ensure(row.payload?.format===1 && typeof row.payload.op==='string')
  const value=row.payload.data as Job['value']
  ensure(value && typeof value==='object')
  const job:Job={table,key,local:key,value,op:row.payload.op}
  if(table==='images'){
    ensure(/^[0-9a-f]{64}$/.test(key)&&'hash' in value&&value.hash===key)
  }else if(table==='garments'){
    const g=value as Garment
    validateGarment(g,false)
    ensure(g.id===key)
  }else if(table==='favorites'){
    const f=value as Favorite
    ensure(f.source==='personal'&&date(f.date)&&f.ref.top&&f.ref.bottom&&key===favoriteId(f))
    ensure(f.key===favoriteKey('personal',f.ref))
    job.local=f.key
  }else if(table==='journal'){
    const e=value as Entry
    ensure(e.source==='personal'&&date(e.date)&&key===e.date&&Number.isSafeInteger(e.updatedAt))
    ensure(e.outfit.top&&e.outfit.bottom&&(e.weather===null||validSettings(e.weather)))
    const refs=new Set<string>()
    for(const piece of piecesOf(e.outfit)){
      validateGarment(piece,false)
      ensure(piece.originalRef===piece.processedRef && piece.status==='Available')
      refs.add(piece.processedRef)
    }
    ensure(Array.isArray(e.refs)&&e.refs.length===refs.size&&e.refs.every(k=>refs.delete(k)))
  }else{
    ensure(prefKeys.includes(key)&&'value' in value&&typeof value.value==='string')
    ensure(key==='dwear.collection'?['demo','personal'].includes(value.value):validSettings(JSON.parse(value.value)))
  }
  for(const [col,v] of Object.entries(fields(job)))if(col!=='payload')ensure(row[col]===v)
  return job
}
