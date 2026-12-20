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
export const demoPieces: Piece[] = samples.map(sample => {
  const path = import.meta.env.BASE_URL + 'demo/' + sample.id + '.webp'
  const createdAt = Date.UTC(2026, 11, 19)
  return { ...defaults(sample.category), ...sample, originalRef: path, processedRef: path,
    demo: true, createdAt, updatedAt: createdAt }
})

export const slots = ['top', 'bottom'] as const
export type Slot = typeof slots[number]
export type Look = Record<Slot, Piece> & { shoes?: Piece }
export type LookIds = { top: string; bottom: string; shoes?: string }
export const wrap = (index: number, size: number) => ((index % size) + size) % size

export function makePool(items: Piece[]) {
  const available = items.filter(p => p.status === 'Available')
  return {
    top: available.filter(p => p.category === 'Tops' || p.category === 'Outerwear'),
    bottom: available.filter(p => p.category === 'Bottoms'),
    shoes: available.filter(p => p.category === 'Shoes'),
  }
}
export type Pool = ReturnType<typeof makePool>
export const ids = (look: Look): LookIds => ({ top: look.top.id, bottom: look.bottom.id, shoes: look.shoes?.id })
export const same = (a: LookIds, b: LookIds) => a.top === b.top && a.bottom === b.bottom && a.shoes === b.shoes
export function resolveLook(pool: Pool, ref?: LookIds): Look | undefined {
  if (!ref) return
  const top = pool.top.find(p => p.id === ref.top)
  const bottom = pool.bottom.find(p => p.id === ref.bottom)
  const shoes = pool.shoes.find(p => p.id === ref.shoes)
  if (top && bottom && (!ref.shoes || shoes)) return { top, bottom, shoes }
}

const demoLooks: LookIds[] = [
  { top: 'poplin', bottom: 'charcoal', shoes: 'sneakers' },
  { top: 'crew', bottom: 'ivory', shoes: 'sneakers' },
  { top: 'harrington', bottom: 'denim', shoes: 'sneakers' },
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
export function shuffle(pool: Pool, look: Look, locked: Slot[] = []): Look {
  const result = { ...look }
  for (const slot of slots) if (!locked.includes(slot)) result[slot] = next(pool[slot], look[slot])
  if (pool.shoes.length && locked.length < 2) result.shoes = look.shoes ? next(pool.shoes, look.shoes) : pool.shoes[0]
  return result
}
