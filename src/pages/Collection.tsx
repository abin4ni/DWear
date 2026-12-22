import { useLayoutEffect, useRef, useState } from 'react'
import { sessionSignal } from '../auth/session'
import { formatDate, parts, type Favorite } from '../data/history'
import { demoPieces, makePool, resolveLook, type Look, type Piece } from '../data/wardrobe'
import { swatches } from '../data/swatches'
import { Dialog } from '../components/Dialog'
import { Icon } from '../components/Icon'
import { Photo } from '../components/Photo'
import { Source, type Collection } from '../components/Source'
import css from './Collection.module.css'

type Props = {
  items: Piece[]; source: Collection; change: (s: Collection)=>void
  favorites: Favorite[]; choose: (l:Look)=>void; remove:(f:Favorite)=>void
  view:(p:Piece)=>void; locked:boolean
  busy:boolean; error:string; retry:()=>void; loading:boolean
}

const categories = {top:'Tops',bottom:'Bottoms',outerwear:'Outerwear',shoes:'Shoes'}

function catalogue(props:Props) {
  const demo=props.source==='demo'
  const items=demo ? demoPieces : props.items.filter(p=>!p.demo)
  const byId=new Map(items.map(p=>[p.id,p]))
  const pool=makePool(items)
  const rows=props.favorites.filter(f=>f.source===props.source)
    .sort((a,b)=>b.date.localeCompare(a.date) || (a.key<b.key?-1:a.key>b.key?1:0))
    .map((f,index)=>{
      const look=resolveLook(pool,f.ref)
      const pieces=parts.filter(slot=>f.ref[slot]).map(slot=>{
        const piece=byId.get(f.ref[slot]!)
        const legacy=slot==='top' && !f.ref.outerwear && piece?.category==='Outerwear'
        const status=!piece?'Missing':!legacy && piece.category!==categories[slot]?'Category changed':piece.status
        return {slot,piece,status}
      })
      const problems=[...new Set(pieces.map(p=>p.status).filter(s=>s!=='Available'))]
      return {f,look,pieces,problems,index}
    })
  return {rows,byId,pool}
}
type Row=ReturnType<typeof catalogue>['rows'][number]

function Plate({row,lazy=false}:{row:Row;lazy?:boolean}) {
  return <span className={css.plate}>
    {row.pieces.map(({slot,piece})=>piece &&
      <Photo key={slot} data-slot={slot} piece={piece} loading={lazy?'lazy':'eager'} decoding="async"/>)}
    {!row.pieces.some(p=>p.piece) && <span>Missing</span>}
  </span>
}

export function CollectionPage(props:Props) {
  return <Saved key={props.source} {...props}/>
}

function Saved(props:Props) {
  const {source,change,busy,loading,error,retry,locked}=props
  const {rows,pool,byId}=catalogue(props)
  const [grid,setGrid]=useState(false)
  const [selected,select]=useState<string>()
  const [open,setOpen]=useState(false)
  const current=rows.find(r=>r.f.key===selected)
  const featured=rows.find(r=>r.look)
  const list=!grid && featured?[featured,...rows.filter(r=>r!==featured)]:rows
  const buttons=useRef(new Map<string,HTMLButtonElement>())
  const mode=useRef<HTMLButtonElement>(null)
  const previous=useRef(false)
  const anchor=useRef<{key:string;y:number}|undefined>(undefined)
  const blocked=loading || !!error || busy
  const colors=[...new Set(current?.pieces.map(p=>p.piece?.color.trim().toLowerCase()))]
    .filter((c):c is string=>!!c && swatches.has(c))

  useLayoutEffect(()=>{
    if (!current && selected && !loading) select(undefined)
    if (open && !current) setOpen(false)
    if (previous.current && (!open || !current)) {
      const trigger=selected && buttons.current.get(selected)
      if(trigger) trigger.focus({preventScroll:true})
      else mode.current?.focus()
    }
    previous.current=open && !!current
  },[open,current,selected,loading])

  useLayoutEffect(()=>{
    const saved=anchor.current
    if(!saved)return
    const node=buttons.current.get(saved.key)
    node?.closest('[data-scroll-root]')?.scrollBy(0,node.getBoundingClientRect().top-saved.y)
    anchor.current=undefined
  },[grid])
  function switchMode(next:boolean) {
    if(next===grid)return
    const root=mode.current?.closest('[data-scroll-root]')
    if(root?.scrollTop){
      for(const row of list){
        const key=row.f.key
        const rect=buttons.current.get(key)?.getBoundingClientRect()
        if(rect && rect.bottom>100 && rect.top<innerHeight-100){
          if(!anchor.current || key===selected)anchor.current={key,y:rect.top}
          if(key===selected || !selected)break
        }
      }
    }
    setGrid(next)
  }
  function useLook(row:Row) {
    if(sessionSignal.aborted || blocked || row.f.source!==source)return
    const look=resolveLook(pool,row.f.ref)
    if(look)props.choose(look)
  }
  function remove(f:Favorite) {
    if(!blocked && !sessionSignal.aborted && f.source===source)props.remove(f)
  }
  return <main className={css.page}>
    <div className={css.heading}>
      <div><div className="eyebrow">The Personal Lookbook</div>
        <h1><em>My</em> Collection</h1></div>
      <div className={css.toolbar}>
        <Source source={source} change={change}/>
        <div className={css.modes}>
          <button ref={mode} aria-pressed={!grid} onClick={()=>switchMode(false)}>Lookbook</button>
          <button aria-pressed={grid} onClick={()=>switchMode(true)}>Grid</button>
        </div>
      </div>
    </div>
    {error?<p role="alert">{error} <button onClick={retry}>Retry</button></p>:
      loading&&!rows.length?<p>Opening collection…</p>:
      !rows.length?<div className={css.empty}>
        <Icon name="heart" size={32}/>
        <h2>No saved looks yet</h2>
        <p>Tap the heart on Today to save a look.</p>
        <a className={css.primary} href="#/today">Explore Today →</a>
      </div>:
      <section aria-label="Saved looks" className={css.catalogue} data-mode={grid?'grid':'book'}>
        {list.map((row,i)=>{
          const {f,look,problems}=row
          const hero=!grid && row===featured
          const label='Look '+String(row.index+1).padStart(2,'0')
          return <article key={f.key} data-featured={hero||undefined} data-selected={selected===f.key||undefined}>
            <button className={css.cover} aria-haspopup="dialog"
              ref={node=>{if(node)buttons.current.set(f.key,node);else buttons.current.delete(f.key)}}
              onClick={()=>{select(f.key);setOpen(true)}}>
              <Plate row={row} lazy={i>1}/>
              {hero && <span className={css.feature}>Featured look</span>}
              <span className={css.caption}><strong>{label}</strong><time dateTime={f.date}>{formatDate(f.date)}</time></span>
              {!look && <span className={css.problem}>Unavailable · {problems.join(' · ')}</span>}
            </button>
            <button className={css.heart} aria-label="Remove favorite" disabled={blocked} onClick={()=>remove(f)}>
              <Icon name="heart" filled size={17}/>
            </button>
          </article>
        })}
      </section>}
    {open && current && <Dialog wide title="Look Focus" busy={busy} close={()=>setOpen(false)}>
      <div className={css.focus}>
        <Plate row={current}/>
        <div>
          <p>Saved {formatDate(current.f.date)} · {current.look?'Available':'Unavailable'}</p>
          {!!colors.length && <div className={css.palette} aria-label="Outfit palette">
            {colors.map(c=><i key={c} title={c} style={{backgroundColor:swatches.get(c)}}/>)}
            {colors.join(' · ')}
          </div>}
          {current.pieces.map(({piece,slot,status})=>
            <div key={slot} className={css.line}>
              {piece?<button disabled={blocked} onClick={()=>{
                const item=byId.get(piece.id)
                if(item && !sessionSignal.aborted)props.view(item)
              }}>
                <strong>{piece.name}</strong>
                <small>{[piece.color,status].filter(Boolean).join(' · ')}</small>
                <span>View in Wardrobe →</span>
              </button>:<p>{categories[slot]} · Missing</p>}
            </div>)}
          {!current.look?<p>Check unavailable pieces in <a href="#/wardrobe">Wardrobe →</a></p>:
            locked && <p>Using this look clears your current locks on Today.</p>}
          <button className={css.primary} disabled={blocked||!current.look} onClick={()=>useLook(current)}>Use this look</button>
          <button className={css.remove} disabled={blocked} onClick={()=>remove(current.f)}>Remove favorite</button>
        </div>
      </div>
    </Dialog>}
  </main>
}
