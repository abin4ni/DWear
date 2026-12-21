export const categories = ['All', 'Tops', 'Bottoms', 'Outerwear', 'Shoes'] as const
export type Category = typeof categories[number]
export type Group = Exclude<Category, 'All'>
export type Details = {
  name: string
  category: Group
  subcategory: string
  color: string
  sleeve: string
  warmth: 'Light' | 'Medium' | 'Heavy'
  status: 'Available' | 'Laundry'
  tags: string[]
}
export type Garment = Details & {
  id: string
  demo: boolean
  originalRef: string
  processedRef: string
  createdAt: number
  updatedAt: number
}
export type Piece = Garment & { preview?: Blob }
export function defaults(category: Group): Details {
  return {
    name: '', category, subcategory: '', color: '', tags: [],
    sleeve: category === 'Tops' || category === 'Outerwear' ? 'Unspecified' : 'N/A',
    warmth: 'Medium', status: 'Available',
  }
}

const samples: Pick<Piece, 'id' | 'name' | 'category' | 'color'>[] = [
  { id: 'harrington', name: 'Harrington Jacket', category: 'Outerwear', color: 'Cream' },
  { id: 'chore', name: 'Chore Jacket', category: 'Outerwear', color: 'Olive' },
  { id: 'hoodie', name: 'Fleece Hoodie', category: 'Tops', color: 'Black' },
  { id: 'ivory', name: 'Wide-Leg Trousers', category: 'Bottoms', color: 'Ivory' },
  { id: 'denim', name: 'Straight Jeans', category: 'Bottoms', color: 'Blue' },
  { id: 'chinos', name: 'Relaxed Chinos', category: 'Bottoms', color: 'Taupe' },
  { id: 'sneakers', name: 'White sneakers', category: 'Shoes', color: 'White' },
  { id: 'charcoal', name: 'Pleated Trousers', category: 'Bottoms', color: 'Charcoal' },
  { id: 'poplin', name: 'Poplin Shirt', category: 'Tops', color: 'White' },
  { id: 'crew', name: 'Merino Sweater', category: 'Tops', color: 'Charcoal' },
  { id: 'polo', name: 'Knit Polo', category: 'Tops', color: 'Espresso' },
  { id: 'oxford', name: 'Oxford Shirt', category: 'Tops', color: 'Blue Stripe' },
]
const sampleDetails: Record<string, Partial<Details>> = {
  polo: { sleeve: 'Short', warmth: 'Light', tags: ['breathable'] },
  poplin: { sleeve: 'Long', warmth: 'Light' },
  oxford: { sleeve: 'Long' },
  hoodie: { sleeve: 'Long', warmth: 'Heavy', subcategory: 'Fleece' },
  crew: { sleeve: 'Long', warmth: 'Heavy', subcategory: 'Wool knit' },
  ivory: { warmth: 'Light', tags: ['linen'] }, denim: { warmth: 'Heavy' },
  chore: { warmth: 'Light' }, harrington: { warmth: 'Medium' },
}
export const demoPieces: Piece[] = samples.map(sample => {
  const path = import.meta.env.BASE_URL + 'demo/' + sample.id + '.webp'
  const createdAt = Date.UTC(2026, 11, 19)
  return { ...defaults(sample.category), ...sample, ...sampleDetails[sample.id], originalRef: path, processedRef: path,
    demo: true, createdAt, updatedAt: createdAt }
})

export const slots = ['top', 'bottom'] as const
export type Slot = typeof slots[number]
export type Look = Record<Slot, Piece> & { shoes?: Piece; outerwear?: Piece }
export type LookIds = { top: string; bottom: string; shoes?: string; outerwear?: string }
export const wrap = (index: number, size: number) => ((index % size) + size) % size

export function makePool(items: Piece[]) {
  const available = items.filter(p => p.status === 'Available')
  return {
    top: available.filter(p => p.category === 'Tops'),
    bottom: available.filter(p => p.category === 'Bottoms'),
    outerwear: available.filter(p => p.category === 'Outerwear'),
    shoes: available.filter(p => p.category === 'Shoes'),
  }
}
export type Pool = ReturnType<typeof makePool>
export const ids = (look: Look): LookIds => ({ top: look.top.id, bottom: look.bottom.id, shoes: look.shoes?.id, outerwear: look.outerwear?.id })
export const same = (a: LookIds, b: LookIds) => a.top === b.top && a.bottom === b.bottom && a.shoes === b.shoes && a.outerwear === b.outerwear
export function missingPieces(pool: Pool) {
  if (!pool.top.length) return pool.bottom.length ? 'an available top' : 'an available top and bottom'
  if (!pool.bottom.length) return 'an available bottom'
}
export function resolveLook(pool: Pool, ref?: LookIds, allowLegacy = true): Look | undefined {
  if (!ref) return
  // Previously saved looks could use a jacket in the top slot.
  const top = pool.top.find(p => p.id === ref.top) ??
    (allowLegacy && !ref.outerwear ? pool.outerwear.find(p => p.id === ref.top) : undefined)
  const bottom = pool.bottom.find(p => p.id === ref.bottom)
  const shoes = pool.shoes.find(p => p.id === ref.shoes)
  const outerwear = pool.outerwear.find(p => p.id === ref.outerwear)
  if (top && bottom && (!ref.shoes || shoes) && (!ref.outerwear || (outerwear && top.category === 'Tops')))
    return { top, bottom, shoes, outerwear }
}

const demoLooks: LookIds[] = [
  { top: 'poplin', bottom: 'charcoal', shoes: 'sneakers' },
  { top: 'crew', bottom: 'ivory', shoes: 'sneakers' },
  { top: 'oxford', bottom: 'denim', shoes: 'sneakers' },
]

export function initialLook(pool: Pool, index: number): Look | undefined {
  if (!pool.top.length || !pool.bottom.length) return
  if (pool.top[0].demo) return resolveLook(pool, demoLooks[index])
  const top = pool.top[index % pool.top.length]
  const bottom = pool.bottom[Math.floor(index / pool.top.length) % pool.bottom.length]
  const shoes = pool.shoes.length ? pool.shoes[Math.floor(index / (pool.top.length * pool.bottom.length)) % pool.shoes.length] : undefined
  return { top, bottom, shoes }
}
export function canShuffle(pool: Pool, locked: Slot[] = []) {
  return slots.some(slot => !locked.includes(slot) && pool[slot].length > 1) ||
    (locked.length < 2 && pool.shoes.length > 1)
}
function next(choices: Piece[], piece: Piece, step?: number) {
  const offset = step ?? 1 + Math.floor(Math.random() * (choices.length - 1))
  return choices[wrap(choices.indexOf(piece) + offset, choices.length)]
}
export function changePiece(pool: Pool, look: Look, slot: Slot, step: number): Look {
  return { ...look, [slot]: next(pool[slot], look[slot], step) }
}
