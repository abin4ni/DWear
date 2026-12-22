import { localDay, piecesOf, type Entry } from './history'
import { swatches } from './swatches'
import type { Piece } from './wardrobe'

const compare = (a:string,b:string) => a < b ? -1 : a > b ? 1 : 0

// Dates are the local calendar keys stored in Journal. Omit month for the lifetime view.
export function journalReport(items: Piece[], entries: Entry[], month?: string) {
  const wardrobe = new Map(items.filter(p=>!p.demo).map(p=>[p.id,p]))
  const days = new Map<string,Entry>()
  for (const entry of entries) {
    if (entry.source !== 'personal' || localDay(new Date(entry.date+'T12:00:00')) !== entry.date) continue
    const previous = days.get(entry.date)
    if (!previous || previous.updatedAt < entry.updatedAt) days.set(entry.date,entry)
  }

  const ever = new Set<string>()
  const worn = new Map<string,{piece:Piece; count:number; last:string; historical:boolean}>()
  const colours = new Map<string,number>()
  let recorded = 0, totalColours = 0, last = ''
  for (const [date,entry] of days) {
    const inPeriod = !month || date.startsWith(month+'-')
    if (inPeriod) {
      recorded++
      if (date > last) last = date
    }
    const seen = new Set<string>()
    for (const piece of piecesOf(entry.outfit)) {
      if (piece.demo || seen.has(piece.id)) continue
      seen.add(piece.id)
      ever.add(piece.id)
      if (!inPeriod) continue
      const row = worn.get(piece.id)
      if (!row) worn.set(piece.id,{piece,count:1,last:date,historical:!wardrobe.has(piece.id)})
      else {
        row.count++
        if (date>row.last) { row.last=date; row.piece=piece }
      }
      const name = piece.color?.trim().toLowerCase()
      const colour = swatches.has(name) ? name : 'unknown'
      colours.set(colour,(colours.get(colour) ?? 0)+1)
      totalColours++
    }
  }
  const ranked = [...worn.values()].sort((a,b)=>b.count-a.count || compare(b.last,a.last) || compare(a.piece.id,b.piece.id))
  const used = ranked.filter(r=>!r.historical).length
  const available = [...wardrobe.values()].filter(p=>p.status==='Available')
  const active = available.filter(p=>worn.has(p.id))
  const average = active.reduce((sum,p)=>sum+worn.get(p.id)!.count,0) / (active.length || 1)
  return {
    recorded, last, ranked, used, total:wardrobe.size,
    usage:wardrobe.size ? Math.round(100*used/wardrobe.size) : null,
    totalColours, colours:[...colours].sort(([a,x],[b,y])=>y-x || compare(a,b)),
    never:available.filter(p=>!ever.has(p.id)),
    skipped:available.filter(p=>ever.has(p.id) && !worn.has(p.id)),
    less:active.filter(p=>worn.get(p.id)!.count<average).map(piece=>({piece,count:worn.get(piece.id)!.count})),
  }
}
