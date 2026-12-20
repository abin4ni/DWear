import type { Collection } from '../components/Source'
import type { Settings } from '../weather/useWeather'
import { ids, type Look, type LookIds, type Piece } from './wardrobe'

export type Favorite = { key: string; source: Collection; ref: LookIds; date: string }
export type Entry = {
  date: string
  source: Collection
  outfit: Look
  weather: Settings | null
  updatedAt: number
  refs: string[]
}
export const parts = ['top','bottom','outerwear','shoes'] as const
export const piecesOf = (look: Look) => parts.map(k => look[k]).filter((p): p is Piece => !!p)
export const favoriteKey = (source: Collection, ref: LookIds) => JSON.stringify([source,...parts.map(k=>ref[k])])

export function localDay(d = new Date()) {
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export function formatDate(date: string) {
  return new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
}
export function snapshot(date: string, look: Look, weather: Settings | null, previous?: Entry): Entry {
  const source = look.top.demo ? 'demo' : 'personal'
  const refs = source === 'demo' ? [] : [...new Set(piecesOf(look).map(p=>p.processedRef))]
  return { date, source, refs, weather, outfit: look, updatedAt: Math.max(Date.now(), (previous?.updatedAt ?? 0)+1) }
}

// Snapshot rows reference only the display image. No original file or duplicate Blob.
export function serializeEntry(entry: Entry) {
  const outfit = { ...entry.outfit }
  for (const part of parts) {
    const p = outfit[part]
    if (!p) continue
    const { preview, ...meta } = p
    outfit[part] = { ...meta, originalRef: meta.processedRef }
  }
  return { ...entry, outfit }
}
export function insights(items: Piece[], entries: Entry[]) {
  const worn = new Map<string, string[]>()
  const personal = entries.filter(e => e.source === 'personal')
  for (const entry of personal) {
    for (const id of new Set(Object.values(ids(entry.outfit)))) {
      if (id) {
        const dates = worn.get(id) ?? []
        dates.push(entry.date)
        worn.set(id,dates)
      }
    }
  }
  const counts = items.map(piece => {
    const dates = worn.get(piece.id) ?? []
    return { piece, count: dates.length, last: dates.sort().at(-1) }
  })
  const frequent = counts.filter(c=>c.count).sort((a,b)=>b.count-a.count || b.last!.localeCompare(a.last!))
  return { total: items.length, logged: personal.length, frequent, unused: counts.filter(c=>!c.count),
    last: personal.map(e=>e.date).sort().at(-1),
    usage: items.length ? Math.round(100*frequent.length/items.length) : 0 }
}
