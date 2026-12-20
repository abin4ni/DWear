import { scoped } from '../auth/session'
import { useEffect, useState } from 'react'
import { changePiece, ids, initialLook, resolveLook, same, type Look, type LookIds, type Pool, type Slot } from './wardrobe'
import { layer, recommend } from './styling'
import type { Weather } from '../weather/useWeather'

type Choice = { key: string; ref: LookIds; exact?: boolean }
function remembered(key: string, storage: string): Choice | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(storage) || 'null')
    if (saved?.key === key) return saved
  } catch { /* Browsing works without persistence. */ }
}

export function useStyling(pool: Pool, source: string, weather: Weather, onToday: boolean) {
  const { climate, date, settings } = weather
  const storage = scoped('dwear.today.' + source)
  const key = JSON.stringify([source,date,climate,settings.mode,settings.auto?.place])
  const [active, setActive] = useState<Choice>()
  const [sides, setSides] = useState<(Choice | undefined)[]>([])
  const [locks, setLocks] = useState<Slot[]>([])
  const [priority, setPriority] = useState(0)
  useEffect(() => { if (!onToday) setLocks([]) }, [onToday])
  const stored = active?.key === key ? active : climate ? remembered(key, storage) : undefined
  const old = resolveLook(pool, active?.ref)
  const base = locks.length && active?.key !== key ? undefined : resolveLook(pool, stored?.ref)
  const initial = base ?? (climate || locks.length ? recommend(pool, climate, old, locks) : initialLook(pool,2))
  const look = base && stored?.exact ? base : initial && layer(pool,{ ...initial, shoes: initial.shoes ?? pool.shoes[0] },climate)
  const ref = look && ids(look)
  useEffect(() => {
    if (!ref || !onToday) return
    const next = { key, ref, exact: base && stored?.exact ? true : undefined }
    if (active?.key !== key || !same(active.ref, ref)) setActive(next)
    if (climate) {
      try { localStorage.setItem(storage, JSON.stringify(next)) } catch { /* session only */ }
    }
  }, [key, onToday, ref?.top, ref?.bottom, ref?.outerwear, ref?.shoes])
  function reset() { setLocks([]); setActive(undefined); setSides([]) }
  function choose(next: Look) {
    const chosen = { ...next }
    if (look) for (const slot of locks) chosen[slot] = look[slot]
    setActive({ key, ref: ids(layer(pool,chosen,climate)) })
  }
  function recall(next: Look) {
    setLocks([])
    setActive({key, ref: ids(next), exact:true})
  }
  function forget(id: string) {
    if (active && Object.values(active.ref).includes(id)) setActive(undefined)
  }
  const picks: (Look | undefined)[] = []
  const used: Look[] = look ? [look] : []
  for (const i of [priority,1-priority]) {
    const saved = sides[i]
    const wanted = saved?.key === key ? resolveLook(pool,saved.ref) : !climate ? initialLook(pool,i) : undefined
    const candidate = wanted && layer(pool,wanted,climate)
    const pick = candidate && !used.some(l => same(ids(l),ids(candidate))) ? candidate :
      recommend(pool,climate,undefined,[],used)
    if (pick && !used.some(l => same(ids(l),ids(pick)))) {
      picks[i] = pick
      used.push(pick)
    }
  }
  function randomPick(i: number) {
    const next = recommend(pool,climate,picks[i],[],used,true,true)
    if (!next) return
    const copy = picks.map(p => p && { key, ref: ids(p) })
    copy[i] = { key, ref: ids(next) }
    setSides(copy)
    setPriority(i)
  }
  const choices = climate && pool.top.some(p => p.category === 'Tops') ? pool.top.filter(p => p.category === 'Tops') : pool.top
  const canRandom = !!look && locks.length < 2 && (
    (!locks.includes('top') && choices.some(p => p !== look.top)) ||
    (!locks.includes('bottom') && pool.bottom.length > 1) || pool.shoes.length > 1)
  function random() {
    const next = recommend(pool,climate,look,locks,used,true)
    if (next && canRandom) choose(next)
  }
  return { look, recall, choose, reset, forget, picks, randomPick, random, locks, canRandom, canRandomPick: used.length > 2,
    toggle: (slot: Slot) => setLocks(locks.includes(slot) ? locks.filter(s => s !== slot) : [...locks,slot]),
    step: (slot: Slot, delta: number) => { if (look) choose(changePiece(pool,look,slot,delta)) },
  }
}
export type Styling = ReturnType<typeof useStyling>
