import { useState } from 'react'
import { formatDate, insights, localDay, piecesOf, type Entry, type Favorite } from '../data/history'
import { demoPieces, makePool, resolveLook, type Look, type Piece } from '../data/wardrobe'
import { Icon } from '../components/Icon'
import { Photo } from '../components/Photo'
import { Outfit } from '../components/Outfit'
import { RecordEditor } from '../components/RecordEditor'
import { Source, type Collection } from '../components/Source'
import css from './Journal.module.css'

const tabs=['Journal','Favorites','Insights'] as const
type Props = {
  items: Piece[]; entries: Entry[]; source: Collection; change: (s: Collection)=>void
  favorites: Favorite[]; choose: (l:Look)=>void; remove:(f:Favorite)=>void
  log:(previous?:Entry,next?:Entry)=>Promise<void>; busy:boolean
  error:string; retry:()=>void; loading:boolean
}
function Calendar({date, select, entries}: {date:string;select:(date:string)=>void;entries:Entry[]}) {
  const month=new Date(date+'T12:00:00')
  const year=month.getFullYear(), index=month.getMonth()
  const first=new Date(year,index,1,12).getDay()
  const length=new Date(year,index+1,0,12).getDate()
  const today=localDay()
  const dots=new Set(entries.map(e=>e.date))
  function move(offset:number) { select(localDay(new Date(year,index+offset,1,12))) }
  return <section className={css.calendar} aria-label="Calendar">
    <div className={css.month}>
      <h2>{month.toLocaleString('en-US',{month:'long',year:'numeric'})}</h2>
      <button onClick={()=>select(today)} className={css.today}>Today</button>
      <button className="icon" aria-label="Previous month" onClick={()=>move(-1)}><Icon name="left" size={18}/></button>
      <button className="icon" aria-label="Next month" onClick={()=>move(1)}><Icon name="right" size={18}/></button>
    </div>
    <div className={css.grid}>
      {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=><span key={d}>{d}</span>)}
      {Array.from({length},(_,i)=>{
        const key=localDay(new Date(year,index,i+1,12))
        return <button key={key} style={i?undefined:{gridColumnStart:first+1}} aria-pressed={key===date}
          aria-current={key===today?'date':undefined} aria-label={key+(dots.has(key)?' recorded':'')} onClick={()=>select(key)}>
          <span>{i+1}{dots.has(key)&&<i/>}</span>
        </button>
      })}
    </div>
  </section>
}
function Insights({items,entries}:Pick<Props,'items'|'entries'>) {
  const stats=insights(items,entries)
  return <section className={css.stats}>
    <div className={css.numbers}>
      <div><b>{stats.total}</b>Personal pieces</div>
      <div><b>{stats.logged}</b>Outfits worn</div>
      <div><b>{stats.total?stats.usage+'%':'—'}</b>Wardrobe used</div>
    </div>
    <p>{stats.last?'Last worn · '+formatDate(stats.last):'No personal outfits recorded yet.'}</p>
    {!items.length?<a href="#/wardrobe">Open your wardrobe →</a>:<div className={css.columns}>
      <section><h2>Most worn</h2>
        {!stats.frequent.length&&<p>Confirm a look on Today to start.</p>}
        {stats.frequent.map(({piece,count,last})=><div className={css.row} key={piece.id}>
          <Photo piece={piece} alt=""/><span>{piece.name}<small>{formatDate(last!)}</small></span><strong>{count}×</strong>
        </div>)}
      </section>
      <section><h2>Not yet worn</h2>
        {!stats.unused.length&&<p>Every piece has been worn.</p>}
        {stats.unused.map(({piece})=><div className={css.row} key={piece.id}><Photo piece={piece} alt=""/>{piece.name}</div>)}
      </section>
    </div>}
  </section>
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
export function Journal(props:Props) {
  const [tab,setTab]=useState<typeof tabs[number]>('Journal')
  const [date,select]=useState(()=>localDay())
  const [edit,setEdit]=useState(false)
  const entry=props.entries.find(e=>e.date===date)
  const w=entry?.weather
  const range=w?.mode==='Auto'?w.auto:w?.manual
  return <main className={css.page}>
    <h1><em>My</em> Journal</h1>
    <div className={css.tabs} role="group" aria-label="Journal views">
      {tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}
    </div>
    {props.error?<p role="alert">{props.error} <button onClick={props.retry}>Retry</button></p>:
      props.loading?<p>Opening journal…</p>:tab==='Insights'?<Insights {...props}/>:tab==='Favorites'?<Saved {...props}/>:
      <div className={css.spread}>
        <Calendar entries={props.entries} date={date} select={select}/>
        <section className={css.preview} aria-label="Selected day">
          <h2>{formatDate(date)}</h2>
          {entry?<><small>{entry.source==='demo'?'Demo Collection':'My Wardrobe'}{range && ' · '+w?.mode+' '+Math.round(range.low)+'° – '+Math.round(range.high)+'°C'}</small>
            <div className={css.look}><Outfit look={entry.outfit}/>
              {entry.outfit.outerwear && <Photo piece={entry.outfit.outerwear}/>}
            </div>
            <p>{piecesOf(entry.outfit).map(p=>p.name).join(' · ')}</p>
            <button className={css.edit} onClick={()=>setEdit(true)}>Edit entry <Icon name="edit" size={15}/></button>
          </>:<div className={css.empty}><p>No outfit recorded.</p>{date===localDay()&&<a href="#/today">Choose today’s look →</a>}</div>}
        </section>
      </div>}
    {edit&&entry&&<RecordEditor entry={entry} previous={entry} pieces={entry.source==='demo'?demoPieces:props.items}
      save={props.log} close={()=>setEdit(false)}/>}
  </main>
}
