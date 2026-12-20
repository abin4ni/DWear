import type { Pool } from '../data/wardrobe'
import { Icon } from './Icon'

export type Collection = 'demo' | 'personal'
export type CollectionProps = {
  source: Collection
  change: (next: Collection) => void
  pool: Pool
  styling: import('../data/useStyling').Styling
  loading: boolean
  error: string
  retry: () => void
  onAdd: () => void
}

export function Source({ source, change }: { source: Collection; change: (next: Collection) => void }) {
  return <span className="source">
    {source === 'demo' ? 'Demo Collection' : 'My Wardrobe'}<Icon name="down" size={14}/>
    <select aria-label="Collection" value={source} onChange={e => change(e.target.value as Collection)}>
      <option value="demo">Demo Collection</option>
      <option value="personal">My Wardrobe</option>
    </select>
  </span>
}
