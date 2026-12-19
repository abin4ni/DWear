import { useEffect, useRef, useState } from 'react'
import { photo, pieces, type Piece } from '../data/wardrobe'
import { Icon } from './Icon'
import styles from './Panel.module.css'

const titles = { search: 'Find a piece', add: 'Add clothing', menu: 'DWear', favorites: 'Favorite outfits' }
export type PanelName = keyof typeof titles
export function Panel({ name, close, show, select, favorites, choose }: {
  name: PanelName; close: () => void; show: (name: PanelName) => void; select: (piece: Piece) => void
  favorites: { top: Piece; bottom: Piece }[]; choose: (index: number) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    node.querySelector('input')?.focus()
    return () => node.close()
  }, [])
  const results = pieces.filter(piece => [piece.name, piece.color, piece.category].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <dialog className={styles.dialog} ref={dialog} aria-labelledby="title" onCancel={close}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className={styles.inner}>
      <div className={styles.head}><h2 id="title">{titles[name]}</h2><button className="icon" onClick={close} aria-label="Close"><Icon name="close"/></button></div>
      {name === 'search' && <>
        <input type="search" placeholder="Name, color or category" aria-label="Search demo pieces" value={query} onChange={e => setQuery(e.target.value)}/>
        {!results.length && <p>No matching pieces.</p>}
        {results.map(piece => <button key={piece.id} className={styles.entry} onClick={() => select(piece)}>
          <img src={photo(piece.id)} alt=""/><span>{piece.name}<small>{piece.color}</small></span>
        </button>)}
      </>}
      {name === 'menu' && <>
        <p>Daily Wear · Demo collection · v0.1</p>
        <button className={styles.entry} onClick={() => show('favorites')}>Favorite outfits ({favorites.length}) <Icon name="right" size={16}/></button>
        <button className={styles.entry} onClick={() => show('add')}>Add clothing <Icon name="add" size={17}/></button>
      </>}
      {name === 'add' && <p>This demo uses sample clothing. Adding your own photos will be available in a future version.</p>}
      {name === 'favorites' && <>
        <p>{favorites.length ? 'Favorites last until you reload the page.' : 'Tap the heart on Today to keep a look for this session.'}</p>
        {favorites.map(({ top, bottom }, i) => <button className={styles.entry} key={top.id + bottom.id} onClick={() => choose(i)}>
          <img src={photo(top.id)} alt=""/><img src={photo(bottom.id)} alt=""/>{top.name} + {bottom.name}
        </button>)}
      </>}
    </div>
  </dialog>
}
