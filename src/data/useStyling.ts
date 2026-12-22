import { useEffect, useMemo, useState } from 'react'
import { scoped } from '../auth/session'
import { localDay, parts } from './history'
import { ids, initialLook, resolveLook, same, type Look, type LookIds, type Piece, type Pool } from './wardrobe'
import { recommend } from './styling'
import type { Weather } from '../weather/useWeather'
import type { Collection } from '../components/Source'

export type Part = keyof Look
type Pins = Partial<LookIds>
type Choice = {
  date: string
  ref?: LookIds
  legacyTop?: true
  pins: Pins
  origin: 'suggested' | 'favorite' | 'journal' | 'specified' | 'edited'
}
const slotFor = { Tops:'top', Bottoms:'bottom', Outerwear:'outerwear', Shoes:'shoes' } as const

function restore(key: string, date: string): Choice {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null')
    const validIds = (value: unknown) => !!value && typeof value === 'object' && !Array.isArray(value) &&
      Object.entries(value).every(([key,id]) => parts.includes(key as Part) && typeof id === 'string' && id.length > 0)
    if (saved?.date === date && validIds(saved.pins) &&
        (!saved.ref || (validIds(saved.ref) && saved.ref.top && saved.ref.bottom)) &&
        ['suggested','favorite','journal','specified','edited'].includes(saved.origin)) {
      return {date,ref:saved.ref,pins:saved.pins,origin:saved.origin,legacyTop:saved.legacyTop === true ? true : undefined}
    }
  } catch { /* Session state still works without storage. */ }
  return { date, pins:{}, origin:'suggested' }
}

// Constrain the input, preserving the original temperature weights and ranking.
function constrained(pool: Pool, pins: Pins) {
  const result = {...pool}
  for (const slot of parts) {
    if (!pins[slot]) continue
    result[slot] = pool[slot].filter(p => p.id === pins[slot])
    if (!result[slot].length) return
  }
  return result
}

export function useStyling(pool: Pool, source: Collection, weather: Weather, onToday: boolean) {
  const date = localDay()
  const storage = scoped('dwear.daily.v1.' + source)
  const low = weather.climate?.low, high = weather.climate?.high
  const climate = useMemo(() => low == null || high == null ? undefined : {low,high}, [low,high])
  const [active,setActive] = useState<{key:string; value:Choice}>()
  const stored = useMemo(() => restore(storage,date), [storage,date])
  const choice = active?.key === storage && active.value.date === date ? active.value : stored
  const {pins,ref,origin,legacyTop} = choice
  const limited = useMemo(() => constrained(pool,pins),[pool,pins])
  const look = useMemo(() => {
    if (ref) {
      const resolved = resolveLook(pool,ref,!!legacyTop)
      return resolved && parts.every(s => !pins[s] || pins[s] === resolved[s]?.id) ? resolved : undefined
    }
    if (!limited) return
    if (!climate && !Object.keys(pins).length) return initialLook(pool,2)
    const next = recommend(limited,climate)
    if (next && pins.outerwear) next.outerwear = limited.outerwear[0]
    return next
  }, [pool,limited,climate,ref,pins,legacyTop])
  const locks = parts.filter(k => pins[k])
  const invalid = (!look && !!ref) || !limited
  function save(value: Choice) { setActive({key:storage,value}) }
  useEffect(() => {
    if (!onToday) return
    if (look && !ref) {
      save({...choice,ref:ids(look)})
      return
    }
    if (choice !== active?.value) save(choice)
    try { localStorage.setItem(storage,JSON.stringify(choice)) } catch { /* session only */ }
  }, [choice,storage,onToday,look])

  // Only a recalled old look may use a jacket as a top. A later recategorization invalidates normal looks.
  function reference(next: Look) {
    return {ref:ids(next),legacyTop:next.top.category === 'Outerwear' ? true as const : undefined}
  }
  function choose(next: Look, kind: Choice['origin'] = 'suggested') {
    if (parts.some(k => pins[k] && next[k]?.id !== pins[k])) return
    save({date,...reference(next),pins,origin:kind})
  }
  function recall(next: Look, origin: 'favorite' | 'journal' = 'favorite') {
    save({date,...reference(next),pins:{},origin})
  }
  function specify(piece: Piece) {
    const slot = slotFor[piece.category]
    const next = {...pins,[slot]:piece.id}
    // A historical jacket in the top slot cannot double as an outer layer.
    if (slot === 'outerwear' && look?.top.category === 'Outerwear') delete next.top
    save({date,pins:next,origin:'specified'})
  }
  function toggle(slot: Part) {
    if (!look?.[slot]) return
    const next = {...pins}
    if (next[slot]) delete next[slot]
    else next[slot] = look[slot].id
    save({date,...reference(look),pins:next,origin:'edited'})
  }
  function replace(slot: Part, piece: Piece) {
    if (!look || pins[slot] || !pool[slot].includes(piece)) return
    choose({...look,[slot]:piece},'edited')
  }
  function suggest(avoid: Look[], random: boolean) {
    if (!limited || !look) return
    const next = recommend(limited,climate,look,[],avoid,random)
    if (!next) return
    if (pins.outerwear) next.outerwear = limited.outerwear[0]
    if (!avoid.some(other => same(ids(next),ids(other)))) return next
  }
  function explore() {
    const list: Look[] = []
    if (look) for (let i=0;i<3;i++) {
      const next = suggest([look,...list],false)
      if (!next) break
      list.push(next)
    }
    return list
  }
  function reset() { save({date,pins:{},origin:'suggested'}) }
  function repair() {
    const remaining = {...pins}
    for (const k of parts) if (!pool[k].some(p => p.id === pins[k])) delete remaining[k]
    save({date,pins:remaining,origin:'suggested'})
  }
  return {date, look, locks, pins, origin, invalid, toggle, choose, recall, specify, replace, reset, repair,
    explore, random: () => look && suggest([look],true)}
}
export type Styling = ReturnType<typeof useStyling>
