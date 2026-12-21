import { formatDate, piecesOf, type Favorite } from '../data/history'
import { demoPieces, makePool, resolveLook, type Look, type Piece } from '../data/wardrobe'
import { Icon } from '../components/Icon'
import { Photo } from '../components/Photo'
import { Source, type Collection } from '../components/Source'
import css from './Journal.module.css'

type Props = {
  items: Piece[]; source: Collection; change: (s: Collection)=>void
  favorites: Favorite[]; choose: (l:Look)=>void; remove:(f:Favorite)=>void
  busy:boolean; error:string; retry:()=>void; loading:boolean
}
export function CollectionPage(props: Props) {
  return <main className={css.page}>
    <h1><em>My</em> Collection</h1>
    {props.error ? <p role="alert">{props.error} <button onClick={props.retry}>Retry</button></p> :
      props.loading ? <p>Opening collection…</p> : <Saved {...props}/>}
  </main>
}

function Saved({items,source,change,favorites,choose,remove,busy}:Props) {
  const pool=makePool(source==='personal'?items:demoPieces)
  return <section className={css.saved}>
    <div className="eyebrow"><Source source={source} change={change}/></div>
    {!favorites.length && <p>Tap the heart on Today to save a look.</p>}
    {favorites.map(f=>{
      const look=resolveLook(pool,f.ref)
      const list=look?piecesOf(look):Object.values(f.ref).map(id=>pool.top.concat(pool.bottom,pool.outerwear,pool.shoes).find(p=>p.id===id)).filter((p):p is Piece=>!!p)
      return <div className={css.row} key={f.key}>
        <button className={css.use} onClick={()=>look && choose(look)} disabled={!look}>
          <span className={css.strip}>{list.map(p=><Photo piece={p} key={p.id} alt=""/>)}</span>
          <span><small>{formatDate(f.date)}</small>{look?list.map(p=>p.name).join(' · '):'Unavailable · A piece was removed, changed or is in laundry.'}
          {look&&<strong>Load on Today →</strong>}</span>
        </button>
        <button className="icon" disabled={busy} onClick={()=>remove(f)} aria-label="Remove favorite"><Icon name="heart" filled size={19}/></button>
      </div>
    })}
  </section>
}
