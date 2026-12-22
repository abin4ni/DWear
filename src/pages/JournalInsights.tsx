import { useMemo, useState } from 'react'
import { journalReport } from '../data/journalReport'
import { formatDate, type Entry } from '../data/history'
import { swatches } from '../data/swatches'
import type { Piece } from '../data/wardrobe'
import { Photo } from '../components/Photo'
import css from './Journal.module.css'

type Props={items:Piece[];entries:Entry[];month:string;view:(p:Piece)=>void}

export function JournalInsights({items,entries,month,view}:Props) {
  const [all,setAll]=useState(false)
  const period=all?undefined:month
  const stats=useMemo(()=>journalReport(items,entries,period),[items,entries,period])
  const {recorded,ranked,usage,total,used,last,colours,totalColours,never,skipped,less}=stats
  function suggestion(p:Piece,label:string) {
    return <button key={p.id} onClick={()=>view(p)} className={css.item}>
      <Photo piece={p} alt="" loading="lazy"/>
      <span>{p.name}<small>{label}</small></span><strong>→</strong>
    </button>
  }
  return <section className={css.report} aria-label="Personal wardrobe report">
    <div className={css.scope}>
      <h2>{all?'All time':'Monthly insights'}</h2>
      <button className={css.link} onClick={()=>setAll(!all)}>{all?'Back to month':'View all time'}</button>
    </div>
    <div className={css.numbers}>
      <div><b>{recorded}</b>Days recorded</div>
      <div><b>{ranked.length}</b>Pieces worn</div>
      <div><b>{usage===null?'—':usage+'%'}</b>Wardrobe usage</div>
    </div>
    <p>{total?used+' of '+total+' pieces in your current wardrobe, including laundry.':'No current personal wardrobe to measure.'}
      {last?' Last worn · '+formatDate(last):' No personal outfits recorded for this period.'}</p>
    <div className={css.columns}>
      <section>
        <h2>Most worn</h2>
        {!ranked.length && <p>No pieces recorded.</p>}
        {ranked.map(({piece,count,last,historical})=><div key={piece.id} className={css.item}>
          <Photo piece={piece} alt="" loading="lazy"/>
          <span>{piece.name}<small>{historical?'Historical · ':''}{formatDate(last)}</small></span>
          <strong>{count}×</strong>
        </div>)}
      </section>
      <section>
        <h2>Colour story</h2>
        {!colours.length?<p>No colours recorded.</p>:<>
          <p>Saved colour labels · one count per piece per day</p>
          <div className={css.bar} aria-hidden="true">
            {colours.map(([name,n])=><i key={name} style={{flex:n,background:swatches.get(name)}}/>)}
          </div>
          {colours.map(([name,n])=><div className={css.colour} key={name}>
            <i style={{background:swatches.get(name)}}/>{name}
            <span>{n} · {Math.round(100*n/totalColours)}%</span>
          </div>)}
        </>}
      </section>
    </div>
    <section className={css.discover}>
      <h2>Rediscover your wardrobe</h2>
      <p>Available pieces · Select to view in My Wardrobe.</p>
      {less.length>0 && <p>Less worn means below the average of available pieces worn {all?'across all dates':'this month'}.</p>}
      {!never.length && !skipped.length && !less.length && <p>No matching pieces.</p>}
      <div>
        {never.map(p=>suggestion(p,'Never worn · all time'))}
        {skipped.map(p=>suggestion(p,'Not worn this month'))}
        {less.map(({piece,count})=>suggestion(piece,'Less worn · '+count+'× '+(all?'all time':'this month')))}
      </div>
    </section>
  </section>
}
