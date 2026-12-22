import { ids, same, type Look, type Piece, type Pool, type Slot } from './wardrobe'
import type { Range } from '../weather/service'

// Warmth targets use a continuous scale from Light (0) to Heavy (2).
export const bands = [
  { min: 30, target: 0, sleeve: 0, text: 'Light short sleeves' },
  { min: 26, target: .25, sleeve: 0, text: 'Breathable layers' },
  { min: 22, target: .5, sleeve: .5, text: 'Light layers' },
  { min: 18, target: 1, sleeve: 1, text: 'Long sleeves' },
  { min: 14, target: 1.4, sleeve: 1, text: 'Warm knits' },
  { min: 10, target: 1.85, sleeve: 1, text: 'Sweater weather' },
  { min: -Infinity, target: 2, sleeve: 1, text: 'Warm layers' },
]
const layerRules = { cold: 14, cool: 18, mild: 22, swing: 8 }
export const band = (temp: number) => bands.find(b => temp >= b.min)!
export const swing = (r: Range) => r.high - r.low >= layerRules.swing
export function coatTarget(r: Range) {
  if (r.low < layerRules.cold) return 2
  if (r.low < layerRules.cool) return 1
  if (r.low < layerRules.mild || swing(r)) return 0
}
function score(p: Piece, target: number, sleeve?: number) {
  const tags = [p.subcategory, ...p.tags].join(' ')
  const bias = /wool|knit|fleece|down|thermal|羊毛|針織|保暖|羽絨/i.test(tags) ? .35 :
    /linen|breathable|mesh|summer|薄|麻|涼|透氣/i.test(tags) ? -.35 : 0
  const warmth = Math.min(2, Math.max(0, { Light: 0, Medium: 1, Heavy: 2 }[p.warmth] + bias))
  const length = ['Short','Sleeveless'].includes(p.sleeve) ? 0 : p.sleeve === 'Long' ? 1 : .5
  return 10 - 3 * Math.abs(warmth - target) - (sleeve == null ? 0 : 4 * Math.abs(length - sleeve))
}
export function layer(pool: Pool, look: Look, r?: Range) {
  const target = r && coatTarget(r)
  const outerwear = target == null || look.top.category === 'Outerwear' ? undefined :
    pool.outerwear.slice().sort((a,b) => score(b,target) - score(a,target))[0]
  return { ...look, outerwear }
}
export function weatherMismatch(look: Look, r: Range) {
  const { target, sleeve } = band(r.high)
  const coat = coatTarget(r)
  return score(look.top,target,sleeve) < 6 || score(look.bottom,target) < 6 ||
    (look.outerwear ? coat == null || score(look.outerwear,coat) < 6 : coat != null && look.top.category !== 'Outerwear')
}

export function advice(look: Look, r: Range, locks: Slot[]) {
  const { target, sleeve, text } = band(r.high)
  if (locks.some(slot => score(look[slot], target, slot === 'top' ? sleeve : undefined) < 6 ||
    (look[slot].category === 'Outerwear' && coatTarget(r) == null)))
    return 'Locked piece may not suit this weather.'
  if (look.outerwear) return (swing(r) ? 'Layer with ' : 'Bring ') + look.outerwear.name
  if (coatTarget(r) != null && look.top.category !== 'Outerwear') return 'Layering suggested · no available jacket'
  return text
}

// Four finalists per slot suffice to avoid up to three previously shown looks.
// This bounds the combination search regardless of wardrobe size.
export function recommend(pool: Pool, r?: Range, current?: Look, locks: Slot[] = [], avoid: Look[] = [], random = false, side = false): Look | undefined {
  if (!pool.top.length || !pool.bottom.length) return
  const rule = r && band(r.high)
  function rank(items: Piece[], slot: Slot | 'shoes') {
    const fixed = current && slot !== 'shoes' && locks.includes(slot) ? current[slot] : undefined
    return (fixed ? [fixed] : items).map(piece => {
      const fit = rule ? score(piece, rule.target, slot === 'top' ? rule.sleeve : undefined) : 0
      const variety = random ? Math.random() * (rule ? 2.5 : 1) : 0
      const repeat = random && !rule && piece === current?.[slot] ? 2 : 0
      return { piece, value: fit + variety - repeat }
    }).sort((a,b) => b.value - a.value).slice(0,4)
  }
  const upper = rank(pool.top,'top'), lower = rank(pool.bottom,'bottom'), shoes = rank(pool.shoes,'shoes')
  const options: { look: Look; value: number }[] = []
  for (const a of upper) for (const b of lower) for (const c of shoes.length ? shoes : [undefined]) {
    options.push({ look: { top: a.piece, bottom: b.piece, shoes: c?.piece }, value: a.value + b.value + (c?.value ?? 0) })
  }
  const matches = (a: Look, b: Look) => same(ids({ ...a, outerwear: undefined }), ids({ ...b, outerwear: undefined }))
  const ranked = options.sort((a,b) => b.value-a.value).filter(x => !random || !current || !matches(current,x.look))
  const best = ranked.find(x => !avoid.some(other => matches(other,x.look))) ??
    (side ? ranked.find(x => !avoid[0] || !matches(avoid[0],x.look)) : ranked[0])
  if (best) return layer(pool,best.look,r)
  if (random && !side && options.length === 1) return layer(pool,options[0].look,r)
}
