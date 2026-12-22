import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { categories, type Category, type Piece } from '../data/wardrobe'
import { formatDate, piecesOf, type Entry } from '../data/history'
import { Rack } from '../components/Rack'
import { Icon } from '../components/Icon'
import { Photo } from '../components/Photo'
import { Dialog } from '../components/Dialog'
import { Source, type CollectionProps } from '../components/Source'
import styles from './Wardrobe.module.css'

type Filters = { query?: string; status?: Piece['status']; alphabetical?: boolean }
export type Selection = Filters & { category: Category; id?: string }
type Props = Omit<CollectionProps, 'pool' | 'styling'> & {
  pieces: Piece[]
  entries: Entry[]
  selection: Selection
  onChange: (selection: Selection) => void
  edit: (piece: Piece) => void
  stylePiece: (id: string, source: CollectionProps['source']) => void
}

function FiltersDialog({selection, apply, close}: {
  selection: Selection; apply: (s: Selection) => void; close: () => void
}) {
  const [draft, set] = useState(selection)
  return <Dialog title="Filter & sort" busy={false} close={close}>
    <form className={styles.filters} onSubmit={e => {e.preventDefault(); apply(draft); close()}}>
      <label>Search wardrobe<input type="search" placeholder="Name, color or tag" value={draft.query ?? ''}
        onChange={e => set({...draft, query:e.target.value})}/></label>
      <label>Availability<select value={draft.status ?? ''} onChange={e => set({...draft, status:e.target.value as Filters['status']})}>
        <option value="">All pieces</option><option>Available</option><option>Laundry</option>
      </select></label>
      <label>Sort by<select value={draft.alphabetical ? 'name' : 'default'} onChange={e => set({...draft, alphabetical:e.target.value === 'name'})}>
        <option value="default">Wardrobe order</option><option value="name">Name A–Z</option>
      </select></label>
      <div><button type="button" onClick={() => set({category:selection.category, id:selection.id})}>Reset</button>
        <button className={styles.primary}>Apply</button></div>
    </form>
  </Dialog>
}

function GarmentFocus({piece, entries, close, edit, stylePiece}: {
  piece: Piece; entries: Entry[]; close: () => void; edit: () => void; stylePiece: () => void
}) {
  const dates = entries.filter(e => e.source === (piece.demo ? 'demo' : 'personal') &&
    piecesOf(e.outfit).some(p => p.id === piece.id)).map(e => e.date).sort()
  return <Dialog wide title="Garment Focus" busy={false} close={close}>
    <div className={styles.focus}>
      <Photo piece={piece}/>
      <div>
        <span className="eyebrow">{piece.category} · {piece.status}</span>
        <h2>{piece.name}</h2>
        <p>{[piece.subcategory,piece.color,...piece.tags].filter(Boolean).join(' · ')}</p>
        <p>{dates.length ? 'Worn ' + dates.length + (dates.length === 1 ? ' time' : ' times') +
          ' · Last worn ' + formatDate(dates.at(-1)!) : 'Never worn'}</p>
        {piece.status === 'Available' ? <button className={styles.primary} onClick={stylePiece}>Style this piece</button>
          : <p>Finish laundry before styling this piece.</p>}
        {!piece.demo && <button className={styles.manage} onClick={edit}>Edit / Delete</button>}
      </div>
    </div>
  </Dialog>
}

function Grid({items, current, open}: {items: Piece[]; current: Piece; open: (p: Piece) => void}) {
  const grid = useRef<HTMLDivElement>(null)
  // Delay Blob URL creation as well as network image decoding.
  const [visible, setVisible] = useState(new Set<string>())
  useLayoutEffect(() => {
    const container = grid.current!
    const observer = new IntersectionObserver(entries => {
      setVisible(previous => {
        const next = new Set(previous)
        for (const e of entries) {
          const key = (e.target as HTMLElement).dataset.tile!
          if (e.isIntersecting) next.add(key)
          else next.delete(key)
        }
        return next
      })
    }, {root:container.closest('[data-scroll-root]'),rootMargin:'360px 0px'})
    for (const tile of container.children) observer.observe(tile)
    return () => observer.disconnect()
  }, [items])
  useLayoutEffect(() => {
    const tile = grid.current?.querySelector('[aria-pressed=true]')
    if (tile) tile.scrollIntoView({block:'nearest'})
  }, [])
  return <div className={styles.grid} ref={grid}>
    {items.map(p => <button key={p.id} data-tile={p.id} aria-pressed={p.id === current.id} onClick={() => open(p)}>
      <span>{visible.has(p.id) && <Photo piece={p} alt="" loading="lazy"/>}</span>
      <strong>{p.name}</strong><small>{p.category}{p.status === 'Laundry' && ' · Laundry'}</small>
    </button>)}
  </div>
}

export function Wardrobe({ selection, pieces, entries, edit, stylePiece, onChange, onAdd, source, change, loading, error, retry }: Props) {
  const {category, id, query, status, alphabetical} = selection
  const [mode, setMode] = useState<'Rack' | 'Grid'>('Rack')
  const [filters, setFilters] = useState(false)
  const [detail, setDetail] = useState<string>()
  const trigger = useRef<HTMLElement | null>(null)
  const last = useRef({index:0,category})
  const items = useMemo(() => {
    const term = query?.toLowerCase().trim()
    const list = pieces.filter(p => (category === 'All' || p.category === category) &&
      (!status || p.status === status) && (!term || [p.name,p.category,p.subcategory,p.color,p.status,
        p.sleeve,p.warmth,...p.tags].join(' ').toLowerCase().includes(term)))
    return alphabetical ? list.sort((a,b) => a.name.localeCompare(b.name)) : list
  }, [pieces, category, query, status, alphabetical])
  const found = items.findIndex(p => p.id === id)
  const initial = (!id || last.current.category !== category)
    ? source === 'demo' ? Math.floor((items.length - 1) / 2) : 0
    : last.current.index
  const index = found >= 0 ? found : Math.min(initial, items.length - 1)
  const piece = items[index]
  const select = (p: Piece) => onChange({...selection,id:p.id})
  useLayoutEffect(() => {
    if (piece) {
      last.current = {index,category}
      if (piece.id !== id) select(piece)
    }
    if (detail && detail !== piece?.id) setDetail(undefined)
  }, [index, piece, id, detail, category])
  function focus(p: Piece) {
    trigger.current = document.activeElement as HTMLElement
    select(p)
    setDetail(p.id)
  }
  useEffect(() => {
    if (!detail && trigger.current) {
      if (!document.querySelector('dialog[open]')) trigger.current.focus({preventScroll:true})
      trigger.current = null
    }
  }, [detail])
  const closeDetail = () => setDetail(undefined)
  const count = [query?.trim(),status,alphabetical].filter(Boolean).length
  return <main className={styles.page} data-mode={mode}>
    <div className={styles.heading}>
      <h1><em>My</em> Wardrobe</h1>
      <div className="eyebrow"><Source source={source} change={change}/> · {items.length} {items.length === 1 ? 'piece' : 'pieces'}</div>
    </div>
    <div className={styles.toolbar}>
      <button className={styles.filter} onClick={() => setFilters(true)}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M2 7h6m4 0h10M2 17h11m4 0h5"/><circle cx="10" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>
        </svg>Filter{count ? ' (' + count + ')' : ''}
      </button>
      <div role="group" aria-label="Categories" className={styles.categories}>
        {categories.map(c => <button key={c} aria-pressed={category === c}
          onClick={() => onChange({...selection,category:c})}>{c}</button>)}
      </div>
      <div role="group" aria-label="View" className={styles.mode}>
        {(['Rack','Grid'] as const).map(m => <button key={m} aria-label={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m}</button>)}
      </div>
    </div>
    {error || !piece ? <div className={styles.empty} role="status">
      {error ? <>{error}<button onClick={retry}>Retry</button></> : loading ? 'Opening your wardrobe…' :
        <><h2>{pieces.length ? 'No matching pieces' : 'Your wardrobe is empty'}</h2>
          {!!pieces.length && <button onClick={() => onChange({category:'All',id})}>Clear filters</button>}
          <button className={styles.primary} onClick={onAdd}>{pieces.length ? 'Add a piece' : 'Add your first piece'}</button></>}
    </div> : mode === 'Grid' ? <Grid items={items} current={piece} open={focus}/> : <>
      <Rack items={items} index={index} select={select} focus={focus}/>
      <div className={styles.caption} aria-live="polite">
        <h2>{piece.demo ? piece.name : <button aria-label="Edit clothing" onClick={() => edit(piece)}>
          <span>{piece.name}</span><Icon name="edit" size={15}/></button>}</h2>
        <small>{[piece.category,piece.color,...piece.tags,piece.status].filter(Boolean).join(' · ')}</small>
        <div>{String(index+1).padStart(2,'0')}<progress value={index+1} max={items.length} aria-label="Piece position"/>{String(items.length).padStart(2,'0')}</div>
      </div>
    </>}
    {filters && <FiltersDialog selection={selection} apply={onChange} close={() => setFilters(false)}/>}
    {!error && detail && piece?.id === detail && <GarmentFocus piece={piece} entries={entries}
      close={closeDetail} stylePiece={() => {closeDetail(); stylePiece(piece.id, source)}} edit={() => {closeDetail(); edit(piece)}}/>}
  </main>
}
