import { scoped, owner } from '../auth/session'
import { imageId, transaction } from './storage'
import { categories, demoPieces, type Garment, type LookIds } from './wardrobe'
import { favoriteKey, localDay, parts, piecesOf, type Entry, type Favorite } from './history'
import { validSettings } from '../weather/useWeather'

const preferenceKeys = ['dwear.collection','dwear.weather.v1','dwear.today.personal','dwear.today.demo']
type Preferences = Record<string,string | null>
export type Data = {
  format?:number
  garments: Garment[]
  favorites: Favorite[]
  journal: Entry[]
  preferences: Preferences
  blobs: Map<string,Blob>
}
type ImageInfo = { key: string; size: number; type: string }
type Manifest = Omit<Data,'blobs'> & {
  owner?: string; format: number; app: string; created: string; images: ImageInfo[]; missing: string[]
}
type Progress = (status: string) => void
const limit = 1024 ** 3
const maxIndex = 16 * 1024 ** 2
const magic = 'DWEAR01\n'
const headerLength = 80 // signature, 8 hex digits for JSON byte length, 64 for SHA-256
const encoder = new TextEncoder()
const digest = /^[a-f0-9]{64}$/
function check(ok: unknown, message = 'Invalid or damaged backup. Nothing was replaced.'): asserts ok {
  if (!ok) throw new Error(message)
}
function settings(guest=false) {
  return Object.fromEntries(preferenceKeys.map(k=>[k,localStorage.getItem(guest?k:scoped(k))]))
}
function setPreferences(values: Preferences) {
  for (const k of preferenceKeys) {
    const value = values[k]
    if (value == null) localStorage.removeItem(scoped(k))
    else localStorage.setItem(scoped(k),value)
  }
}
function sizeCheck(n: number) {
  check(n <= limit,'Backup exceeds the 1 GiB limit.')
}
function isDate(date: string) {
  return typeof date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && localDay(new Date(date+'T12:00:00')) === date
}
const validId = (s: unknown) => typeof s==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(s)
const text = (v: unknown) => typeof v==='string' && v.length<=512
export function validateGarment(p: Garment, demo: boolean) {
  check(p && validId(p.id) && p.demo === demo && text(p.name) && p.name.trim() && text(p.color) &&
    text(p.subcategory) && text(p.sleeve) && categories.slice(1).includes(p.category) &&
    ['Light','Medium','Heavy'].includes(p.warmth) && ['Available','Laundry'].includes(p.status) &&
    Array.isArray(p.tags) && p.tags.every(text) && Number.isSafeInteger(p.createdAt) && Number.isSafeInteger(p.updatedAt) &&
    !('preview' in p))
  if (demo) check(demoPieces.some(d=>d.id===p.id && d.category===p.category))
  else check(typeof p.originalRef==='string' && typeof p.processedRef==='string' &&
    digest.test(p.originalRef) && digest.test(p.processedRef) && !demoPieces.some(d=>d.id===p.id))
}
function validateLook(ref: LookIds) {
  check(ref && validId(ref.top) && validId(ref.bottom) &&
    Object.keys(ref).every(k=>parts.includes(k as keyof LookIds) && validId(ref[k as keyof LookIds])))
  check(new Set(Object.values(ref)).size === Object.keys(ref).length)
}
function validate(m: Manifest) {
  check(m.format===1||m.format===2,'Unsupported backup version.')
  check(m.format===1 ? owner()==='guest' && m.owner===undefined : m.owner===owner(),
    'This backup belongs to another account or guest wardrobe.')
  check(typeof m.app==='string' && /^\d+\.\d+\.\d+(-alpha\.\d+)?$/.test(m.app) && typeof m.created==='string' && Number.isFinite(Date.parse(m.created)))
  for (const list of [m.garments,m.favorites,m.journal,m.images,m.missing]) check(Array.isArray(list) && list.length<=50000)
  for (const key of preferenceKeys) {
    const raw = m.preferences[key]
    if (raw===null) continue
    check(typeof raw==='string' && raw.length<=16384)
    if (key==='dwear.collection') check(raw==='demo'||raw==='personal')
    else if (key==='dwear.weather.v1') check(validSettings(JSON.parse(raw)))
    else {
      const saved=JSON.parse(raw)
      check(typeof saved.key==='string')
      validateLook(saved.ref)
    }
  }
  const ids = new Set<string>(), keys = new Set<string>(), used = new Set<string>()
  for (const p of m.garments) {
    validateGarment(p,false)
    check(!ids.has(p.id))
    ids.add(p.id)
    used.add(p.originalRef); used.add(p.processedRef)
  }
  const missing = new Set<string>()
  for (const f of m.favorites) {
    check(isDate(f.date) && ['demo','personal'].includes(f.source))
    validateLook(f.ref)
    check(f.key===favoriteKey(f.source,f.ref) && !keys.has(f.key))
    keys.add(f.key)
    for (const id of Object.values(f.ref)) {
      const demo = demoPieces.some(d=>d.id===id)
      check(demo === (f.source==='demo'))
      if (!demo && !ids.has(id)) missing.add(id)
    }
  }
  const declared=new Set(m.missing)
  check(missing.size===m.missing.length && [...missing].every(id=>declared.has(id)))
  const dates = new Set<string>()
  for (const e of m.journal) {
    check(isDate(e.date) && !dates.has(e.date) && Number.isSafeInteger(e.updatedAt) &&
      ['demo','personal'].includes(e.source) && (e.weather===null || validSettings(e.weather)))
    dates.add(e.date)
    const look=e.outfit
    check(look.top && look.bottom && Object.keys(look).every(k=>parts.includes(k as keyof LookIds)))
    const list=piecesOf(look)
    check(new Set(list.map(p=>p.id)).size===list.length)
    check((look.top.category==='Tops'||(!look.outerwear && look.top.category==='Outerwear')) &&
      look.bottom.category==='Bottoms' && (!look.outerwear||look.outerwear.category==='Outerwear') && (!look.shoes||look.shoes.category==='Shoes'))
    for (const p of list) {
      validateGarment(p,e.source==='demo')
      check(p.originalRef===p.processedRef && p.status==='Available')
    }
    const refs=new Set(e.source==='demo'?[]:list.map(p=>p.processedRef))
    check(Array.isArray(e.refs) && e.refs.length===refs.size && [...refs].every(k=>e.refs.includes(k)))
    for (const key of refs) used.add(key)
  }
  for (const img of m.images) {
    check(used.delete(img.key) && Number.isSafeInteger(img.size) && img.size>0 && img.size<=25*1024**2 &&
      typeof img.type==='string' && /^(image\/(jpeg|jpg|pjpeg|png|webp|hei[cf](-sequence)?)|application\/octet-stream)?$/i.test(img.type))
  }
  check(!used.size,'Missing image reference in backup.')
}
export async function readData(guest=false) {
  const data: Data = {garments:[],favorites:[],journal:[],preferences:settings(guest),blobs:new Map()}
  await transaction('readonly',(items,images)=>{
    for (const name of ['garments','favorites','journal'] as const) {
      const req=items.transaction.objectStore(name).getAll()
      req.onsuccess=()=>{ data[name]=req.result }
    }
    const req=images.openCursor()
    req.onsuccess=()=>{
      const c=req.result
      if(c){ data.blobs.set(String(c.key),c.value); c.continue() }
    }
  },guest)
  return data
}
export async function verifyImage(key: string, blob: Blob, display: boolean) {
  check(await imageId(blob)===key,'An image is damaged. Nothing was replaced.')
  const head = String.fromCharCode(...new Uint8Array(await blob.slice(0,16).arrayBuffer()))
  const heif=head.slice(4,8)==='ftyp' && /^(hei[cxms]|mif1|msf1|hev[cx])$/.test(head.slice(8,12))
  check(head.startsWith('\x89PNG\r\n\x1a\n') || head.startsWith('\xff\xd8\xff') ||
    (head.startsWith('RIFF') && head.slice(8,12)==='WEBP') || (!display && heif))
  // HEIF originals can be preserved on browsers that only decode the processed preview.
  if (!heif) {
    const img=new Image()
    const url=URL.createObjectURL(blob)
    try {
      img.src=url
      await img.decode()
      if(display) check(img.naturalWidth<=1280 && img.naturalHeight<=1280)
    } finally { img.removeAttribute('src'); URL.revokeObjectURL(url) }
  }
}
export async function exportBackup(progress: Progress, recoveryId?:string) {
  progress('Reading wardrobe…')
  let data:Data|undefined
  if(recoveryId){
    await transaction('readonly',(items,_,abort)=>{
      if(owner()==='guest')return abort('Account required.')
      const req=items.transaction.objectStore('sync').get('recovery/'+recoveryId)
      req.onsuccess=()=>{data=req.result?.before}
    })
    check(data,'Recovery point unavailable.')
  }else data=await readData()
  const {blobs,...rows}=data
  // The local sync cache can retain a blob after a remote tombstone.
  const referenced=new Set([...rows.garments.flatMap(g=>[g.originalRef,g.processedRef]),...rows.journal.flatMap(e=>e.refs)])
  for(const key of blobs.keys())if(!referenced.has(key))blobs.delete(key)
  const current=new Set(rows.garments.map(p=>p.id))
  const missing=[...new Set(rows.favorites.filter(f=>f.source==='personal').flatMap(f=>Object.values(f.ref)).filter(id=>id && !current.has(id)))]
  const images=[...blobs].map(([key,blob])=>({key,size:blob.size,type:blob.type}))
  const manifest: Manifest = {format:2,owner:owner(),app:'0.5.0-alpha.4',created:new Date().toISOString(),...rows,missing,images}
  const index=new Blob([JSON.stringify(manifest)])
  check(index.size<=maxIndex,'Backup index is too large.')
  sizeCheck(headerLength+index.size+images.reduce((sum,i)=>sum+i.size,0))
  validate(JSON.parse(await index.text()))
  let i=0
  for(const [key,blob] of blobs){
    progress('Checking images · '+(++i)+' / '+blobs.size)
    check(await imageId(blob)===key,'A saved image is unreadable.')
  }
  const header=magic+index.size.toString(16).padStart(8,'0')+await imageId(index)
  return new Blob([encoder.encode(header),index,...blobs.values()],{type:'application/octet-stream'})
}
export async function inspectBackup(file: File, progress: Progress): Promise<Data> {
  progress('Checking backup…')
  sizeCheck(file.size)
  const header=await file.slice(0,headerLength).text()
  check(header.startsWith(magic),'Unsupported backup format or version.')
  const size=Number('0x'+header.slice(8,16))
  check(size>0 && size<=maxIndex && size+headerLength<=file.size)
  const index=file.slice(headerLength,headerLength+size)
  check(await imageId(index)===header.slice(16))
  const m: Manifest=JSON.parse(await index.text())
  validate(m)
  const previews=new Set([...m.garments.map(g=>g.processedRef),...m.journal.flatMap(e=>e.refs)])
  const blobs=new Map<string,Blob>()
  let offset=headerLength+size
  for (const i of m.images) {
    progress('Validating images · '+(blobs.size+1)+' / '+m.images.length)
    check(offset+i.size<=file.size)
    // Retain immutable verified bytes even if the selected file changes during confirmation.
    const blob=new Blob([await file.slice(offset,offset+i.size).arrayBuffer()],{type:i.type})
    await verifyImage(i.key,blob,previews.has(i.key))
    blobs.set(i.key,blob)
    offset+=i.size
  }
  check(offset===file.size)
  return {format:m.format,garments:m.garments,favorites:m.favorites,journal:m.journal,preferences:m.preferences,blobs}
}

// Keep the old DB until all four stores and the preference mirror succeed.
export async function restoreBackup(data: Data) {
  const previous=settings()
  let changed=false
  try {
    await transaction('readwrite',(items,images,abort)=>{
      const tx=items.transaction
      if(tx.objectStoreNames.contains('sync')){
        const state=tx.objectStore('sync')
        const pending=tx.objectStore('outbox').count()
        const read=state.get('state')
        read.onsuccess=()=>{
          if(pending.result || read.result.conflict)return abort('Resolve pending sync changes before restoring.')
          state.put({...read.result,legacy:true,migration:undefined,prefs:{}},'state')
        }
      }
      for(const name of ['garments','favorites','journal'] as const){
        const store=items.transaction.objectStore(name)
        store.clear()
        for (const row of data[name]) store.add(row)
      }
      images.clear()
      for (const [key,blob] of data.blobs) images.add(blob,key)
      images.count().onsuccess=()=>{
        changed=true
        try { setPreferences(data.preferences) }
        catch { abort('Could not restore settings. Original wardrobe kept.') }
      }
    })
  } catch(error) {
    if (changed) setPreferences(previous)
    throw error
  }
}
