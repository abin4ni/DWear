import { useEffect, useMemo, useRef, useState } from 'react'
import { WeatherEntry } from '../weather/WeatherPanel'
import type { Weather } from '../weather/useWeather'
import { coatTarget, weatherMismatch } from '../data/styling'
import { Source, type CollectionProps } from '../components/Source'
import { missingPieces, type Look, type Piece } from '../data/wardrobe'
import { piecesOf, type Entry } from '../data/history'
import type { Part, Styling } from '../data/useStyling'
import { Pick } from '../components/Pick'
import { Dialog } from '../components/Dialog'
import { Photo } from '../components/Photo'
import { Icon, RandomButton } from '../components/Icon'
import { Gallery } from '../components/Gallery'
import styles from './Today.module.css'

type Props = CollectionProps & {
  pending: boolean; onWear: () => void; chosen?: Entry
  weather: Weather; saved: boolean; toggleSaved: () => void; view: (p:Piece) => void
}

const swatches = new Map(Object.entries({
  'blue stripe':'#a1b1c4', blue:'#506d92', charcoal:'#464645', white:'#fff',
  cream:'#e7dcc7', olive:'#797953', ivory:'#efe7d7', taupe:'#927f71', espresso:'#543b2e',
  black:'#202020', grey:'#888', gray:'#888', beige:'#d9c6a6', brown:'#78533f',
  navy:'#233550', green:'#56815b', pink:'#dfa7b3', red:'#b4403d', yellow:'#efd05d'
}))

function Details({look,styling,weather}: {look:Look; styling:Styling; weather:Weather}) {
  const colors = [...new Set(piecesOf(look).map(p=>p.color.trim().toLowerCase()))].filter(c=>swatches.has(c))
  const {climate} = weather
  const {locks,origin} = styling
  const sleeve = look.top.sleeve
  return <div className={styles.details}>
    {!!colors.length && <div className={styles.palette} aria-label="Outfit palette">
      {colors.map(c=><i key={c} style={{backgroundColor:swatches.get(c)}} title={c}/>)}<span>{colors.join(' · ')}</span>
    </div>}
    <p>{origin==='favorite' ? 'Loaded from Favorites. ' : origin==='edited' ? 'Your selection. ' : ''}
      {locks.length ? 'Locked · '+locks.map(k=>look[k]?.name).join(', ') : look.top.warmth+' weight'+
        (sleeve==='Unspecified'||sleeve==='N/A'?'':' · '+sleeve+' sleeves')}
    </p>
    {climate && <p>{weatherMismatch(look,climate)
      ? coatTarget(climate)!=null && !look.outerwear ? 'Cooler hours may call for a jacket.' : 'This look may not suit the temperature. Try Random or change a piece.'
      : look.outerwear ? 'An extra layer for cooler hours.' : 'No extra layer needed for this range.'}</p>}
    {weather.error && <p>{weather.current?'Using the cached forecast.':'Forecast unavailable. Try Manual.'}</p>}
    {weather.unsaved && <p>Weather settings are available for this session only.</p>}
  </div>
}

function Explore({styling,weather}: {styling:Styling;weather:Weather}) {
  const [open,setOpen] = useState(false)
  const picks = useMemo(()=>open ? styling.explore() : [],
    [open,styling.look,styling.pins,weather.climate?.low,weather.climate?.high])
  return <section className={styles.explore}>
    <button aria-expanded={open} onClick={()=>setOpen(!open)}>Explore more looks <Icon name="down" size={17}/></button>
    {open && <div>{picks.length ? picks.map((l,i)=><Pick key={i} look={l} select={()=>{
      styling.choose(l)
      setOpen(false)
      document.querySelector('[data-scroll-root]')?.scrollTo(0,0)
    }}/>) : <p>No other looks match your current pieces and locks.</p>}</div>}
  </section>
}

export function Today({styling,weather,saved,toggleSaved,source,change,pool,loading,error,retry,onAdd,pending,onWear,chosen,view}: Props) {
  const {look,locks,invalid} = styling
  const [slot,setSlot] = useState<Part>()
  const [note,notify] = useState('')
  const [swap,setSwap] = useState<{from:Look; to:Look}>()
  const stage = useRef<HTMLDivElement>(null)
  const focused = slot && look?.[slot]
  const locked = slot && locks.includes(slot)
  const alternatives = slot ? pool[slot].filter(p=>p.id!==focused?.id) : []
  const transition = swap?.from === look ? swap : undefined
  useEffect(()=>{
    setSwap(undefined)
    notify('')
    setSlot(undefined)
  },[look])
  const previous = useRef<Part | undefined>(undefined)
  useEffect(()=>{
    if (!slot && previous.current) stage.current?.querySelector<HTMLButtonElement>('[data-part="'+previous.current+'"]')?.focus({preventScroll:true})
    previous.current=slot
  },[slot])
  function random() {
    const next=styling.random()
    notify(next?'':'No other look matches. Try unlocking a piece or adding clothes.')
    setSwap(look && next ? {from:look,to:next} : undefined)
  }
  const missing=missingPieces(pool)
  return <main className={styles.page}>
    <div className={styles.edit}>
      <div className={styles.intro}>
        <time className="eyebrow" dateTime={styling.date}>{new Date(styling.date+'T12:00:00').toLocaleDateString('en-US',
          {weekday:'long',month:'long',day:'numeric'})}</time>
        <h1>The <em>Daily</em> Edit</h1>
        <div className={styles.context}><Source source={source} change={change}/><WeatherEntry weather={weather}/></div>
      </div>
      {look && !error ? <>
        <div ref={stage} className={styles.stage}>
          <Gallery look={look} locks={locks} swap={transition} focus={setSlot} toggle={styling.toggle}
            finish={next=>{setSwap(undefined); if(next) styling.choose(next); else notify('Image unavailable. Try Random again.')}}/>
        </div>
        <div className={styles.notes}>
          <Details look={look} styling={styling} weather={weather}/>
          {locks.length>0 && <button className={styles.link} onClick={()=>view(look[locks[0]]!)}>View in Wardrobe →</button>}
        </div>
        <div className={styles.actions}>
          <button className={styles.primary} disabled={pending||!!transition} onClick={onWear}>Wear today</button>
          <RandomButton label="Random outfit" onClick={random}/>
          <button className="circle" disabled={pending||!!transition} aria-pressed={saved} aria-label="Favorite outfit"
            title={saved?'Remove favorite':'Save favorite'} onClick={toggleSaved}>
            <Icon name="heart" filled={saved} size={20}/>
          </button>
        </div>
        {note && <p role="status" className={styles.notice}>{note}</p>}
      </> : <div className={styles.empty} role="status">
        {loading ? 'Opening your wardrobe…' : error ? <>{error}<button onClick={retry}>Retry</button></> : <>
          <h2>{invalid?'A piece is no longer available':locks.length?'Your piece is locked':'Ready for a look?'}</h2>
          {locks.length>0 && !invalid && <p>{locks.map(k=>pool[k].find(p=>p.id===styling.pins[k])?.name).join(', ')}</p>}
          {invalid && <p>A piece was changed, removed or sent to laundry.</p>}
          {missing && <p>Random needs {missing}.</p>}
          {invalid && <button className={styles.link} onClick={styling.repair}>Rebuild with available pieces</button>}
          {!!locks.length && <button className={styles.link} onClick={styling.reset}>Release locks</button>}
          <a className={styles.link} href="#/wardrobe">Back to Wardrobe</a>
          {missing && <button className={styles.primary} onClick={onAdd}>Add a piece</button>}
        </>}
      </div>}
    </div>
    {chosen && <a className={styles.chosen} href="#/journal">
      <span>Today’s chosen look<small>{chosen.source==='demo'?'Demo Collection':'My Wardrobe'} · View Journal →</small></span>
      {piecesOf(chosen.outfit).map(p=><Photo key={p.id} piece={p}/>)}
    </a>}
    {look && !error && <Explore styling={styling} weather={weather}/>}
    {slot && focused && <Dialog title={focused.name} close={()=>setSlot(undefined)} busy={false}>
      <div className={styles.focus}>
        <Photo piece={focused}/>
        <p>{[focused.category,focused.color,...focused.tags].filter(Boolean).join(' · ')}</p>
        <button className={styles.primary} onClick={()=>{styling.toggle(slot);setSlot(undefined)}}>{locked?'Unlock':'Lock'}</button>
        <button className={styles.link} onClick={()=>view(focused)}>View in Wardrobe</button>
        <h3>Replace this piece</h3>
        {locked ? <p>Unlock this piece to replace it.</p> : !alternatives.length ? <p>No other available pieces in this category.</p> :
          alternatives.map(p=><button key={p.id} className={styles.option} onClick={()=>{styling.replace(slot,p);setSlot(undefined)}}>
            <Photo piece={p} alt="" loading="lazy"/>{p.name}</button>)}
      </div>
    </Dialog>}
  </main>
}
