import { categories, pieces, type Category, type Look, type Piece } from '../data/wardrobe'
import { Pick } from '../components/Pick'
import { Rack } from '../components/Rack'
import { Icon } from '../components/Icon'
import styles from './Wardrobe.module.css'

export type Selection = { category: Category; piece: Piece }
type Props = {
  selection: Selection
  onChange: (selection: Selection) => void
  onAdd: () => void
  choose: (look: Look) => void
}
export function Wardrobe({ selection: { category, piece }, onChange, onAdd, choose }: Props) {
  const items = pieces.filter(p => category === 'All' || p.category === category)
  const index = items.indexOf(piece)
  const select = (next: Piece) => onChange({ category, piece: next })
  const firstDot = Math.min(Math.floor(index / 5) * 5, Math.max(0, items.length - 5))
  const dots = items.slice(firstDot, firstDot + 5)
  return <main className="showroom">
    <div className="heading">
      <h1><em>My</em> Wardrobe</h1>
      <p className="eyebrow">Demo collection <span>·</span> {items.length} pieces</p>
    </div>
    <Pick index={0} choose={choose}/>
    <Rack items={items} selected={piece} select={select}/>
    <Pick index={1} choose={choose}/>
    <div className={styles.caption}>
      <h2 aria-live="polite" className="eyebrow">{piece.name}</h2>
      <div className={styles.dots} role="group" aria-label="Nearby pieces">
        {dots.map(p => <button key={p.id} aria-label={'Show ' + p.name} aria-pressed={piece === p} onClick={() => select(p)}/>)}
      </div>
    </div>
    <div className={styles.tools}>
      <div className={styles.categories} role="group" aria-label="Categories">
        {categories.map(c => <button key={c} aria-pressed={category === c} onClick={() => onChange({
          category: c,
          piece: c === 'All' || piece.category === c ? piece : pieces.find(p => p.category === c)!,
        })}>{c}</button>)}
      </div>
      <button className="circle" aria-label="Add clothing" onClick={onAdd}><Icon name="add"/></button>
    </div>
  </main>
}
