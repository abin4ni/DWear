import { account, scoped, queueEnabled, syncEnabled, sessionSignal } from '../auth/session'
import { emptyMeta, prefKeys, queue, trackEntry, trackFavorite } from '../sync/queue'
import { parts, piecesOf, serializeEntry, type Entry, type Favorite } from './history'
import { demoPieces, type Details, type Garment, type Piece } from './wardrobe'

const stores = ['garments', 'images', 'favorites', 'journal']
const imageKeys = ['originalRef', 'processedRef'] as const
export type Photos = { original: Blob; processed: Blob }

function open(guest=false) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const enabled = !guest && !!account()
    const request = indexedDB.open(guest?'dwear-wardrobe':scoped('dwear-wardrobe'), enabled ? 3 : 2)
    let blocked = false
    request.onupgradeneeded = event => {
      const db = request.result
      // Add subsequent migrations in ascending oldVersion order.
      if (event.oldVersion < 1) {
        const garments = db.createObjectStore('garments', { keyPath: 'id' })
        for (const key of imageKeys) garments.createIndex(key, key)
        db.createObjectStore('images')
      }
      if (event.oldVersion < 2) {
        db.createObjectStore('favorites', { keyPath: 'key' })
        db.createObjectStore('journal', { keyPath: 'date' }).createIndex('refs','refs',{multiEntry:true})
      }
      if (enabled && event.oldVersion < 3) {
        const state=db.createObjectStore('sync')
        db.createObjectStore('outbox',{keyPath:'seq',autoIncrement:true})
        // Even untracked old preferences must never trigger a silent migration.
        const legacy=!syncEnabled() || event.oldVersion>0 || prefKeys.some(k=>localStorage.getItem(scoped(k))!==null)
        state.put({...emptyMeta(),legacy},'state')
      }
    }
    request.onblocked = () => {
      blocked = true
      reject(new Error('Close other DWear tabs, then retry.'))
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      if (blocked) return db.close()
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

// Queue dependent requests in IDB events. Resolve only after the whole transaction commits.
export async function transaction(mode: IDBTransactionMode, run: (items: IDBObjectStore, images: IDBObjectStore, abort: (reason: string) => void) => void, guest=false) {
  if(guest&&mode!=='readonly')throw Error('Read only')
  const db = await open(guest)
  try {
    await new Promise<void>((resolve, reject) => {
      const enabled=db.version===3
      const tx = db.transaction(enabled?[...stores,'sync','outbox']:stores, mode)
      if(enabled){
        if(sessionSignal.aborted){tx.abort();reject(new Error('Inactive session'));return}
        const cancel=()=>{try{tx.abort()}catch{/* already finished */}}
        sessionSignal.addEventListener('abort',cancel,{once:true})
        const detach=()=>sessionSignal.removeEventListener('abort',cancel)
        tx.addEventListener('abort',detach)
        tx.addEventListener('complete',detach)
      }
      let failure: unknown
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('Storage operation interrupted.'))
      try {
        run(tx.objectStore('garments'), tx.objectStore('images'), reason => {
          failure = new Error(reason)
          tx.abort()
        })
      } catch (error) {
        failure = error
        tx.abort()
      }
    })
  } finally { db.close() }
}

export async function loadLibrary() {
  let records: Garment[] = [], favorites: Favorite[] = [], journal: Entry[] = []
  const previews = new Map<string, Blob>()
  await transaction('readonly', (items, images, abort) => {
    function fetchPreview(key: string) {
      const read = images.get(key)
      read.onsuccess = () => {
        if (!(read.result instanceof Blob)) return abort('A saved photo could not be read.')
        previews.set(key, read.result)
      }
    }
    const saved = items.transaction.objectStore('favorites').getAll()
    saved.onsuccess = () => { favorites = saved.result }
    const all = items.getAll()
    all.onsuccess = () => { records = all.result }
    const history = items.transaction.objectStore('journal').getAll()
    history.onsuccess = () => {
      journal = history.result
      for (const key of new Set([...records.map(r=>r.processedRef),...journal.flatMap(e=>e.refs)])) fetchPreview(key)
    }
  })
  for (const entry of journal) for (const part of parts) {
    const p = entry.outfit[part]
    if (!p) continue
    if (p.demo) p.processedRef = demoPieces.find(d=>d.id===p.id)!.processedRef
    else p.preview = previews.get(p.processedRef)
  }
  return { favorites, journal, items: records.sort((a,b) => b.createdAt - a.createdAt)
    .map(item => ({ ...item, preview: previews.get(item.processedRef) })) as Piece[] }
}

function release(items: IDBObjectStore, images: IDBObjectStore, key: string) {
  const original = items.index('originalRef').count(key)
  const processed = items.index('processedRef').count(key)
  const history = items.transaction.objectStore('journal').index('refs').count(key)
  history.onsuccess = () => {
    if (!original.result && !processed.result && !history.result) {
      // An offline create followed by a delete still needs the original bytes
      // until all dependent writes (including historical snapshots) commit.
      if(queueEnabled()&&items.transaction.objectStoreNames.contains('sync')){
        const read=images.get(key)
        read.onsuccess=()=>{
          if(read.result)items.transaction.objectStore('sync').put(read.result,'hold/'+key)
        }
      }
      images.delete(key)
    }
  }
}

export async function writeFavorite(row: Favorite, remove: boolean) {
  await transaction('readwrite', items => {
    const store = items.transaction.objectStore('favorites')
    trackFavorite(items.transaction,row,remove)
    if (remove) store.delete(row.key)
    else store.add(row)
  })
}

export async function writeEntry(previous?: Entry, next?: Entry) {
  await transaction('readwrite', (items, images, abort) => {
    const store = items.transaction.objectStore('journal')
    const date = previous?.date ?? next!.date
    const read = store.get(date)
    read.onsuccess = () => {
      if (read.result?.updatedAt !== previous?.updatedAt) return abort('Journal changed in another tab. Reload before editing.')
      if (next) {
        for (const piece of piecesOf(next.outfit)) {
          if (piece.demo || (previous && piecesOf(previous.outfit).some(p => p.id === piece.id && p.updatedAt === piece.updatedAt))) continue
          const check = items.get(piece.id)
          check.onsuccess = () => {
            if (check.result?.updatedAt !== piece.updatedAt) abort('Clothing changed. Refresh and try again.')
          }
        }
        const serialized=serializeEntry(next)
        store.put(serialized)
        trackEntry(items.transaction,previous,serialized)
      } else {
        store.delete(date)
        trackEntry(items.transaction,previous)
      }
      for (const ref of previous?.refs ?? []) if (!next?.refs.includes(ref)) release(items,images,ref)
    }
  })
}

export async function imageId(blob: Blob) {
  const bytes = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('')
}

export async function createPiece(details: Details, photos: Photos): Promise<Piece> {
  const originalRef = await imageId(photos.original)
  const processedRef = await imageId(photos.processed)
  const now = Date.now()
  const record: Garment = { ...details, id: crypto.randomUUID(), originalRef, processedRef, demo: false, createdAt: now, updatedAt: now }
  await transaction('readwrite', (items, images) => {
    const unique = new Map([[originalRef, photos.original], [processedRef, photos.processed]])
    for (const [key, blob] of unique) {
      queue(items.transaction,'images',key,{hash:key})
      const check = images.getKey(key)
      check.onsuccess = () => { if (check.result === undefined) images.add(blob, key) }
    }
    items.add(record)
    queue(items.transaction,'garments',record.id,record)
  })
  return { ...record, preview: photos.processed }
}

export async function mutatePiece(piece: Piece, details?: Details) {
  if (piece.demo) throw new Error('Demo items cannot be changed.')
  const updatedAt = Math.max(Date.now(), piece.updatedAt + 1)
  await transaction('readwrite', (items, images, abort) => {
    const read = items.get(piece.id)
    read.onsuccess = () => {
      const current: Garment | undefined = read.result
      if (!current || current.updatedAt !== piece.updatedAt) return abort('This piece changed in another tab. Refresh before editing.')
      if (details) {
        const next={ ...current, ...details, updatedAt }
        items.put(next)
        queue(items.transaction,'garments',current.id,next)
        return
      }
      items.delete(piece.id)
      queue(items.transaction,'garments',piece.id,null)
      for (const key of new Set([current.originalRef, current.processedRef])) release(items, images, key)
    }
  })
  return { ...piece, ...details, updatedAt }
}

export function storageMessage(error: unknown, action: string) {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') return 'Storage is full. Free space or choose a smaller image and try again.'
  if (error instanceof Error && error.constructor === Error) return error.message
  return 'Could not ' + action + '. Check browser storage access and try again.'
}
