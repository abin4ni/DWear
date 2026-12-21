import { Account } from './Account'
import { useEffect, useRef, useState } from 'react'
import type { Piece, Look } from '../data/wardrobe'
import type { Collection } from './Source'
import { Photo } from './Photo'
import { Icon } from './Icon'
import styles from './Panel.module.css'

const titles = { search: 'Find a piece', menu: 'DWear', favorites: 'Favorite outfits' }
export type PanelName = keyof typeof titles
export function Panel({ name, close, show, select, favorites, unavailable, choose, source, pieces }: {
  name: PanelName; close: () => void; show: (name: PanelName | 'add' | 'backup' | 'storage' | 'login') => void; select: (piece: Piece) => void
  unavailable: number
  pieces: Piece[]; source: Collection
  favorites: Look[]; choose: (index: number) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    node.querySelector('input')?.focus()
    return () => node.close()
  }, [])
  const results = pieces.filter(piece => [piece.name, piece.color, piece.category, piece.subcategory, piece.status, piece.sleeve, piece.warmth, ...piece.tags].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <dialog className={styles.dialog} ref={dialog} aria-labelledby="title" onCancel={close}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className={styles.inner}>
      <div className={styles.head}><h2 id="title">{titles[name]}</h2><button className="icon" onClick={close} aria-label="Close"><Icon name="close"/></button></div>
      {name === 'search' && <>
        <input type="search" placeholder="Name, color, category or tag" aria-label="Search collection" value={query} onChange={e => setQuery(e.target.value)}/>
        {!results.length && <p>No matching pieces.</p>}
        {results.map(piece => <button key={piece.id} className={styles.entry} onClick={() => select(piece)}>
          <Photo piece={piece} loading="lazy" alt=""/><span>{piece.name}<small>{[piece.color, piece.category, piece.status === 'Laundry' && 'Laundry'].filter(Boolean).join(' · ')}</small></span>
        </button>)}
      </>}
      {name === 'menu' && <>
        <p>Daily Wear · {source === 'demo' ? 'Demo Collection' : 'My Wardrobe'} · v0.5.0-alpha.4</p>
        <Account open={()=>show('login')}/>
        <button className={styles.entry} onClick={() => show('favorites')}>Favorite outfits ({favorites.length}) <Icon name="right" size={16}/></button>
        <button className={styles.entry} onClick={() => show('add')}>Add clothing <Icon name="add" size={17}/></button>
        <button className={styles.entry} onClick={() => show('storage')}>Data &amp; Storage <Icon name="right" size={16}/></button>
        <button className={styles.entry} onClick={() => show('backup')}>Data &amp; Backup <Icon name="right" size={16}/></button>
      </>}
      {name === 'favorites' && <>
        <p>{unavailable ? unavailable+' unavailable · Review in Journal → Favorites.' : favorites.length ? 'Choose a saved look to load on Today.' : 'Tap the heart on Today to save a look.'}</p>
        {favorites.map(({ top, bottom, shoes, outerwear }, i) => <button className={styles.entry} key={top.id + bottom.id + shoes?.id + outerwear?.id} onClick={() => choose(i)}>
          <Photo piece={top} alt=""/><Photo piece={bottom} alt=""/>{shoes && <Photo piece={shoes} alt=""/>}{top.name} + {bottom.name}{outerwear && " + " + outerwear.name}
        </button>)}
      </>}
    </div>
  </dialog>
}
