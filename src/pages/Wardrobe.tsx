import { categories, missingPieces, type Category, type Look, type Piece } from '../data/wardrobe'
import { Pick } from '../components/Pick'
import { Rack } from '../components/Rack'
import { Icon } from '../components/Icon'
import { Source, type CollectionProps } from '../components/Source'
import styles from './Wardrobe.module.css'

export type Selection = { category: Category; id?: string }
type Props = CollectionProps & {
  pieces: Piece[]
  selection: Selection
  onChange: (selection: Selection) => void
  edit: (piece: Piece) => void
  choose: (look: Look) => void
}
export function Wardrobe({ selection: { category, id }, pieces, edit, onChange, onAdd, choose, styling, pool, source, change, loading, error, retry }: Props) {
  const missing = missingPieces(pool)
  const items = pieces.filter(p => category === 'All' || p.category === category)
  const piece = items.find(p => p.id === id) ?? items[0]
  const index = items.indexOf(piece)
  const select = (next: Piece) => onChange({ category, id: next.id })
  const firstDot = Math.min(Math.floor(index / 5) * 5, Math.max(0, items.length - 5))
  const dots = items.slice(firstDot, firstDot + 5)
  return <main className="showroom">
    <div className="heading">
      <h1><em>My</em> Wardrobe</h1>
      <p className="eyebrow"><Source source={source} change={change}/> <span>·</span> {items.length} {items.length === 1 ? 'piece' : 'pieces'}</p>
      {piece && missing && <small role="status">Random needs {missing}.</small>}
    </div>
    {piece ? <>
      <Pick index={0} choose={choose} styling={styling}/>
      <Rack items={items} selected={piece} select={select} edit={edit}/>
      <Pick index={1} choose={choose} styling={styling}/>
      <div className={styles.caption}>
        <h2 aria-live="polite" className="eyebrow">
          {piece.demo ? piece.name :
            <button className={styles.details} aria-label="Edit clothing" onClick={() => edit(piece)}>
              <span>{piece.name}</span>{piece.status === 'Laundry' && <small>Laundry</small>}<Icon name="edit" size={15}/>
            </button>}
        </h2>
        {items.length > 1 && <div className={styles.dots} role="group" aria-label="Nearby pieces">
          {dots.map(p => <button key={p.id} aria-label={'Show ' + p.name} aria-pressed={piece === p} onClick={() => select(p)}/>)}
        </div>}
      </div>
    </> : <div className="empty" role="status">
      {loading ? 'Opening your wardrobe…' : error ? <>{error}<button onClick={retry}>Retry</button></> :
        <><h2>{category === 'All' ? 'Your wardrobe is empty' : 'No ' + category.toLowerCase() + ' yet'}</h2>
          <p>{missing ? 'Random needs ' + missing + '.' : 'Try another category.'}</p>
          <button onClick={onAdd}>{pieces.length ? 'Add a piece' : 'Add your first piece'}</button></>}
    </div>}
    <div className={styles.tools}>
      <div className={styles.categories} role="group" aria-label="Categories">
        {categories.map(c => <button key={c} aria-pressed={category === c} onClick={() => onChange({
          category: c, id: piece?.id,
        })}>{c}</button>)}
      </div>
      <button className="circle" aria-label="Add clothing" onClick={onAdd} disabled={loading || !!error}><Icon name="add"/></button>
    </div>
  </main>
}
