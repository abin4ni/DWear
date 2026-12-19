export const categories = ['All', 'Tops', 'Bottoms', 'Outerwear'] as const
export type Category = typeof categories[number]
export type Piece = { id: string; name: string; category: Exclude<Category, 'All'>; color: string }
export const pieces: Piece[] = [
  { id: 'harrington', name: 'Harrington Jacket', category: 'Outerwear', color: 'Cream' },
  { id: 'chore', name: 'Chore Jacket', category: 'Outerwear', color: 'Olive' },
  { id: 'hoodie', name: 'Fleece Hoodie', category: 'Tops', color: 'Black' },
  { id: 'ivory', name: 'Wide-Leg Trousers', category: 'Bottoms', color: 'Ivory' },
  { id: 'denim', name: 'Straight Jeans', category: 'Bottoms', color: 'Blue' },
  { id: 'chinos', name: 'Relaxed Chinos', category: 'Bottoms', color: 'Taupe' },
  { id: 'charcoal', name: 'Pleated Trousers', category: 'Bottoms', color: 'Charcoal' },
  { id: 'poplin', name: 'Poplin Shirt', category: 'Tops', color: 'White' },
  { id: 'crew', name: 'Merino Sweater', category: 'Tops', color: 'Charcoal' },
  { id: 'polo', name: 'Knit Polo', category: 'Tops', color: 'Espresso' },
  { id: 'oxford', name: 'Oxford Shirt', category: 'Tops', color: 'Blue Stripe' },
]
export const photo = (id: string) => import.meta.env.BASE_URL + 'demo/' + id + '.webp'
export const tops = pieces.filter(p => p.category !== 'Bottoms')
export const bottoms = pieces.filter(p => p.category === 'Bottoms')
export const slots = ['top', 'bottom'] as const
export type Slot = typeof slots[number]
export type Look = Record<Slot, Piece>
export const examples: Look[] = [
  { top: pieces[7], bottom: pieces[6] },
  { top: pieces[8], bottom: pieces[3] },
  { top: pieces[0], bottom: pieces[4] },
]
export const wrap = (index: number, size: number) => ((index % size) + size) % size
export function changePiece(look: Look, slot: Slot, step?: number): Look {
  const choices = slot === 'top' ? tops : bottoms
  const offset = step ?? 1 + Math.floor(Math.random() * (choices.length - 1))
  return { ...look, [slot]: choices[wrap(choices.indexOf(look[slot]) + offset, choices.length)] }
}
export function shuffle(look: Look, locked: Slot[] = []) {
  return slots.reduce((next, slot) => locked.includes(slot) ? next : changePiece(next, slot), look)
}
