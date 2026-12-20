import type { Details, Garment, Piece } from './wardrobe'

const version = 1
const stores = ['garments', 'images']
const imageKeys = ['originalRef', 'processedRef'] as const
export type Photos = { original: Blob; processed: Blob }

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('dwear-wardrobe', version)
    let blocked = false
    request.onupgradeneeded = event => {
      const db = request.result
      // Add subsequent migrations in ascending oldVersion order.
      if (event.oldVersion < 1) {
        const garments = db.createObjectStore('garments', { keyPath: 'id' })
        for (const key of imageKeys) garments.createIndex(key, key)
        db.createObjectStore('images')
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
async function transaction(mode: IDBTransactionMode, run: (items: IDBObjectStore, images: IDBObjectStore, abort: (reason: string) => void) => void) {
  const db = await open()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(stores, mode)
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

export async function loadPieces(): Promise<Piece[]> {
  let records: Garment[] = []
  const previews = new Map<string, Blob>()
  await transaction('readonly', (items, images, abort) => {
    const all = items.getAll()
    all.onsuccess = () => {
      records = all.result
      for (const key of new Set(records.map(item => item.processedRef))) {
        const read = images.get(key)
        read.onsuccess = () => {
          if (!(read.result instanceof Blob)) return abort('A saved photo could not be read.')
          previews.set(key, read.result)
        }
      }
    }
  })
  return records.sort((a,b) => b.createdAt - a.createdAt).map(item => ({ ...item, preview: previews.get(item.processedRef) }))
}

async function imageId(blob: Blob) {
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
      const check = images.getKey(key)
      check.onsuccess = () => { if (check.result === undefined) images.add(blob, key) }
    }
    items.add(record)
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
        items.put({ ...current, ...details, updatedAt })
        return
      }
      items.delete(piece.id)
      for (const key of new Set([current.originalRef, current.processedRef])) {
        // A shared blob may also be used in the opposite role by another item.
        const original = items.index('originalRef').count(key)
        const processed = items.index('processedRef').count(key)
        processed.onsuccess = () => {
          if (!original.result && !processed.result) images.delete(key)
        }
      }
    }
  })
  return { ...piece, ...details, updatedAt }
}

export function storageMessage(error: unknown, action: string) {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') return 'Storage is full. Free space or choose a smaller image and try again.'
  if (error instanceof Error && error.constructor === Error) return error.message
  return 'Could not ' + action + '. Check browser storage access and try again.'
}
