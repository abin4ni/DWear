import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { formatDate, localDay, parts, piecesOf, type Entry } from '../data/history'
import { demoPieces, ids, makePool, resolveLook, type Piece } from '../data/wardrobe'
import type { Collection } from '../components/Source'
import { Icon } from '../components/Icon'
import { Photo } from '../components/Photo'
import { RecordEditor } from '../components/RecordEditor'
import { JournalInsights } from './JournalInsights'
import css from './Journal.module.css'

const tabs=['Calendar','Stories','Insights'] as const
type Mode=typeof tabs[number]
type Props = {
  items: Piece[]; entries: Entry[]
  log:(previous?:Entry,next?:Entry)=>Promise<void>
  error:string; retry:()=>void; loading:boolean
  source:Collection; switchTo:(source:Collection)=>void
  wearAgain:(entry:Entry)=>void; locked:boolean
  view:(piece:Piece, source:Collection)=>void
}
const sourceName=(source:Collection)=>source==='demo'?'Demo Collection':'My Wardrobe'
const noon=(date:string)=>new Date(date+'T12:00:00')
const weekday=(date:string)=>noon(date).toLocaleDateString('en-US',{weekday:'long'})

function ArchivePhoto({piece,thumb=false,lazy=false}:{piece:Piece;thumb?:boolean;lazy?:boolean}) {
  const [failed,setFailed]=useState<string|Blob>()
  const image=piece.demo ? piece.processedRef : piece.preview
  if(!image || failed===image)
    return <span className={css.fallback}>{thumb?'•':'Image unavailable'}</span>
  return <Photo piece={piece} alt={thumb?'':piece.name} loading={lazy?'lazy':'eager'}
    decoding="async" onError={()=>setFailed(image)}/>
}

function Spread({entry,lazy=false}:{entry:Entry;lazy?:boolean}) {
  return <span className={css.plate}>
    {parts.map(slot=>{
      const piece=entry.outfit[slot]
      return piece && <span key={slot+piece.processedRef} data-part={slot}>
        <ArchivePhoto piece={piece} lazy={lazy}/>
      </span>
    })}
  </span>
}

function Calendar({date,select,entries}:{date:string;select:(date:string)=>void;entries:Entry[]}) {
  const month=noon(date)
  const year=month.getFullYear(), index=month.getMonth()
  const first=new Date(year,index,1,12).getDay()
  const length=new Date(year,index+1,0,12).getDate()
  const today=localDay()
  const days=new Map(entries.map(e=>[e.date,e]))
  return <section className={css.calendar} aria-label="Calendar">
    <div className={css.grid}>
      {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=><span key={d}>{d}</span>)}
      {Array.from({length},(_,i)=>{
        const key=localDay(new Date(year,index,i+1,12))
        const top=days.get(key)?.outfit.top
        return <button key={key} style={i?undefined:{gridColumnStart:first+1}} aria-pressed={key===date}
          aria-current={key===today?'date':undefined} aria-label={key+(top?' recorded':'')} onClick={()=>select(key)}>
          <span>{i+1}</span>
          {top && <ArchivePhoto key={top.processedRef} piece={top} thumb lazy/>}
        </button>
      })}
    </div>
    <div className={css.legend}><i/>Today <b/>Selected</div>
  </section>
}

type DetailProps=Pick<Props,'items'|'source'|'switchTo'|'wearAgain'|'locked'|'view'> & {
  entry:Entry; edit:()=>void; trigger:React.Ref<HTMLButtonElement>
}
function Detail({entry,items,source,switchTo,wearAgain,locked,view,edit,trigger}:DetailProps) {
  const weather=entry.weather
  const range=weather?.mode==='Auto'?weather.auto:weather?.manual
  const live=entry.source==='demo'?demoPieces:items.filter(p=>!p.demo)
  const valid=resolveLook(makePool(live),ids(entry.outfit),entry.outfit.top.category==='Outerwear')
  const matchingSource=source===entry.source
  const pieces=piecesOf(entry.outfit)
  const missing=pieces.filter(p=>!live.some(item=>item.id===p.id))
  const laundry=pieces.filter(p=>live.some(item=>item.id===p.id && item.status==='Laundry'))
  return <>
    <div className={css.meta}>{sourceName(entry.source)}
      {range && <> · {weather?.mode} {Math.round(range.low)}° – {Math.round(range.high)}°C</>}
    </div>
    <Spread entry={entry}/>
    <ul className={css.names}>
      {pieces.map(p=><li key={p.id}>{p.name}{p.color && <span> · {p.color}</span>}</li>)}
    </ul>
    {!valid ? <div className={css.warning}>
      <p>Cannot wear this look again.</p>
      {missing.map(p=><p key={p.id}>{p.name} · Missing from wardrobe</p>)}
      {laundry.map(p=><p key={p.id}>{p.name} · Laundry</p>)}
      {!missing.length && !laundry.length && <p>A category has changed.</p>}
      <a href="#/wardrobe" onClick={()=>switchTo(entry.source)}>View in Wardrobe →</a>
      {laundry.map(p=><button key={p.id} onClick={()=>view(p,entry.source)}>View {p.name} →</button>)}
    </div> : !matchingSource ?
      <button className={css.link} onClick={()=>switchTo(entry.source)}>Switch to {sourceName(entry.source)} to wear again →</button> :
      locked && <p>This replaces your Today candidate and clears its locks.</p>}
    <div className={css.actions}>
      <button className={css.primary} disabled={!matchingSource || !valid} onClick={()=>wearAgain(entry)}>Wear again</button>
      <button ref={trigger} onClick={edit}>Edit entry <Icon name="edit" size={15}/></button>
    </div>
  </>
}

function Stories({entries,open,date}:{entries:Entry[];open:(date:string)=>void;date:string}) {
  if(!entries.length)return <p className={css.empty}>No stories this month.</p>
  return <section className={css.stories} aria-label="Monthly stories">
    {entries.map((entry,i)=><button key={entry.date} onClick={()=>open(entry.date)}
      aria-current={entry.date===date?'date':undefined} aria-label={'Open '+entry.date}>
      <time dateTime={entry.date}><strong>{entry.date.slice(-2)}</strong>
        <em>{noon(entry.date).toLocaleDateString('en-US',{month:'long'})}</em>
        <small>{weekday(entry.date)}</small></time>
      <Spread entry={entry} lazy={i>0}/>
      <span className={css.byline}>{sourceName(entry.source)} <span>View day →</span></span>
    </button>)}
  </section>
}

export function Journal(props:Props) {
  const [tab,setTab]=useState<Mode>('Calendar')
  const [date,select]=useState(()=>localDay())
  const [editing,edit]=useState<Entry>()
  const detail=useRef<HTMLElement>(null)
  const editTrigger=useRef<HTMLButtonElement>(null)
  const wasEditing=useRef(false)
  useLayoutEffect(()=>{
    if(wasEditing.current && !editing) (editTrigger.current ?? detail.current)?.focus({preventScroll:true})
    wasEditing.current=!!editing
  },[editing])
  const jump=useRef(false)
  const month=date.slice(0,7)
  const current=noon(date)
  const entries=useMemo(()=>props.entries.filter(e=>e.date.startsWith(month+'-'))
    .sort((a,b)=>b.date.localeCompare(a.date)),[props.entries,month])
  const entry=entries.find(e=>e.date===date)
  function move(offset:number) {
    select(localDay(new Date(current.getFullYear(),current.getMonth()+offset,1,12)))
  }
  useEffect(()=>{
    if(jump.current && detail.current){
      jump.current=false
      detail.current.focus({preventScroll:true})
      detail.current.scrollIntoView({block:'nearest'})
    }
  },[tab,date])
  return <main className={css.page}>
    <div className={css.head}>
      <div>
        <div className="eyebrow">The Daily Archive</div>
        <h1 aria-live="polite"><em>{current.toLocaleDateString('en-US',{month:'long'})}</em> {current.getFullYear()}</h1>
      </div>
      <div className={css.tabs} role="group" aria-label="Journal views">
        {tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}
      </div>
    </div>
    <div className={css.toolbar}>
      <button className="icon" aria-label="Previous month" onClick={()=>move(-1)}><Icon name="left" size={18}/></button>
      <button onClick={()=>select(localDay())}>Today</button>
      <button className="icon" aria-label="Next month" onClick={()=>move(1)}><Icon name="right" size={18}/></button>
      <span>{tab==='Insights'?'My Wardrobe only':entries.length+' '+(entries.length===1?'day':'days')+' recorded'}</span>
    </div>
    {props.error?<p role="alert">{props.error} <button onClick={props.retry}>Retry</button></p>:
      props.loading?<p>Opening journal…</p>:tab==='Insights'?
        <JournalInsights key={month} month={month} entries={props.entries} items={props.items} view={p=>props.view(p,'personal')}/>:
      tab==='Stories'?<Stories key={month} entries={entries} date={date} open={day=>{
        jump.current=true
        select(day)
        setTab('Calendar')
      }}/>:
      <div className={css.spread}>
        <Calendar key={month} entries={entries} date={date} select={select}/>
        <section className={css.detail} aria-label="Selected day" tabIndex={-1} ref={detail}>
          <div key={date} className={css.day}>
            <h2>{weekday(date)} <em>·</em> {formatDate(date)}</h2>
            {entry?<Detail {...props} trigger={editTrigger} entry={entry} edit={()=>edit(entry)}/>:
              <div className={css.empty}><p>No outfit recorded.</p>{date===localDay()&&<a href="#/today">Choose today’s look →</a>}</div>}
          </div>
        </section>
      </div>}
    {editing && <RecordEditor entry={editing} previous={editing} pieces={editing.source==='demo'?demoPieces:props.items}
      save={props.log} close={()=>edit(undefined)}/>}
  </main>
}
