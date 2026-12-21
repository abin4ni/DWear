import { useEffect, useState, useSyncExternalStore } from 'react'
import { exportBackup } from '../data/backup'
import { account, owner, sessionSignal, syncEnabled, cloudAvailable, paused, setCloudConsent } from '../auth/session'
import { capacity, commitImport, overview, pauseImport, review, type Plan } from '../sync/migrate'
import { status, subscribe, syncNow } from '../sync/controller'
import { Dialog } from './Dialog'
import { useBlobUrl } from './Photo'
import type { Conflict, Job } from '../sync/queue'
import { cached } from '../sync/db'
import { choices, resolveConflict, type Choice } from '../sync/resolve'
import type { Garment } from '../data/wardrobe'
import type { Entry, Favorite } from '../data/history'
import styles from './DataStorage.module.css'
import css from './Records.module.css'

function details(job:Job){
  const v=job.value
  if(!v)return {State:'Deleted'}
  if('name' in v)return {Name:v.name,Category:v.category,Style:v.subcategory,Tags:v.tags.join(', '),Color:v.color,
    Sleeve:v.sleeve,Warmth:v.warmth,Status:v.status,Photo:v.processedRef.slice(0,10),Updated:new Date(v.updatedAt).toLocaleString()}
  if('outfit' in v)return {Date:v.date,...Object.fromEntries(Object.entries(v.outfit).map(([k,g])=>[k,g.name])),
    Weather:JSON.stringify(v.weather),Updated:new Date(v.updatedAt).toLocaleString()}
  if('ref' in v)return {Saved:v.date,...Object.fromEntries(Object.entries(v.ref).map(([k,id])=>[k,id?.slice(0,8)]))}
  return {Setting:job.key,Value:'value' in v?v.value:v.hash}
}
function Thumbnail({hash}:{hash:string}){
  const [blob,set]=useState<Blob>()
  const src=useBlobUrl(blob)
  useEffect(()=>{let live=true
    void cached(owner(),hash).then(b=>{if(live)set(b)}).catch(()=>{})
    return ()=>{live=false}
  },[hash])
  return src?<img src={src} alt="Piece"/>:<small>Preview unavailable</small>
}
function Compare({c,items,choose}:{c:Conflict;items:Garment[];choose:(v:Choice)=>void}){
  const {job,remote,base}=c
  const rows=[job,{...job,value:remote&&!remote.deleted_at?remote.payload.data as Job['value']:null}]
  const info=rows.map(details)
  const labels={local:'Keep local',cloud:'Keep cloud',both:'Keep both',restore:'Restore deleted record'}
  return <>
    <p>{job.table} · {job.table==='journal'?job.key:'Version review'}. Highlighted fields differ.</p>
    <div className={styles.compare}>{rows.map((r,i)=>{
      const v=r.value
      const hashes=v&&'name' in v?[v.processedRef]:v&&'outfit' in v?(v as Entry).refs:
        v&&'ref' in v?Object.values((v as Favorite).ref).map(id=>items.find(g=>g.id===id)?.processedRef):[]
      return <section key={i}>
        <strong>{i?'Cloud':'Local'} · {i?'v'+(remote?.version??'—'):'base '+(base?.version??'new')}</strong>
        {i===1&&remote&&<small>{new Date(remote.updated_at).toLocaleString()}</small>}
        <div>{hashes.map((h,j)=>h?<Thumbnail key={h+j} hash={h}/>:null)}</div>
        {Object.entries(info[i]).map(([k,value])=><div key={k} className={Reflect.get(info[1-i],k)!==value?styles.diff:''}>
          <small>{k}</small>{String(value||'—')}</div>)}
      </section>
    })}</div>
    {remote?.deleted_at&&<p>The cloud record was deleted. Only restore it intentionally. Requires the approved recovery migration.</p>}
    {job.restore&&<p role="alert">Restore rejected. Verify the recovery migration before retrying.</p>}
    <div className={styles.buttons}>{choices(c).map(k=><button key={k} className={css.secondary}
      onClick={()=>{if(confirm(labels[k]+' for this record? Later edits will remain queued.'))choose(k)}}>{labels[k]}</button>)}</div>
  </>
}
type Info=Awaited<ReturnType<typeof overview>>
function Summary({info}:{info:Info}){
  const {data,meta}=info
  return <dl>
    <dt>Garments</dt><dd>{data.garments.length}</dd><dt>Images</dt><dd>{data.blobs.size}</dd>
    <dt>Favorites</dt><dd>{data.favorites.length}</dd><dt>Journal</dt><dd>{data.journal.length}</dd>
    <dt>Local image cache</dt><dd>{capacity(info.bytes)}</dd>
    <dt>Account images · estimate</dt><dd>{syncEnabled()&&meta?.last?(info.partial?'≥ ':'')+capacity(info.cloud):'Unavailable'}</dd>
    <dt>Project usage / quota</dt><dd>Unavailable</dd>
    <dt>Pending changes</dt><dd>{info.pending}</dd><dt>Unresolved conflicts</dt><dd>{meta?.conflict?1:0}</dd>
  </dl>
}

export function DataStorage({close,backup}:{close:()=>void;backup:()=>void}){
  const state=useSyncExternalStore(subscribe,status)
  const [info,set]=useState<Info>()
  const [plan,preview]=useState<Plan>()
  const [compare,show]=useState(false)
  const [busy,lock]=useState(false)
  const [error,fail]=useState('')
  async function downloadRecovery(id:string){
    const blob=await exportBackup(()=>{},id)
    if(sessionSignal.aborted)return
    const link=document.createElement('a')
    link.href=URL.createObjectURL(blob)
    link.download='DWear-before-import-'+id.slice(0,8)+'.dwear'
    document.body.append(link)
    try{link.click()}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)}
  }
  const [consent,agree]=useState(false)
  const [tick,update]=useState(0)
  const name=account()?.name??'Guest'
  const [allow,setAllow]=useState(false)
  const localMock=name==='Local mock'
  const m=info?.meta?.migration,c=info?.meta?.conflict
  const legacy=syncEnabled()&&info?.meta?.legacy
  useEffect(()=>{
    let live=true
    overview().then(v=>{if(live)set(v)}).catch(()=>{if(live)fail('Unable to read local data.')})
    return ()=>{live=false}
  },[state,tick])
  useEffect(()=>{
    if(!m||m.finished||m.paused||state.phase!=='Syncing…')return
    const timer=setInterval(()=>update(n=>n+1),750)
    return ()=>clearInterval(timer)
  },[m?.id,m?.finished,m?.paused,state.phase])
  async function run(task:()=>Promise<void>){
    if(busy)return
    lock(true);fail('')
    try{await task()}catch(e){fail(e instanceof Error&&e.constructor===Error?e.message:'Could not finish. Data retained. Try again.')}
    finally{update(n=>n+1);lock(false)}
  }
  const back=()=>{preview(undefined);agree(false);show(false);fail('')}
  return <Dialog title={plan?'Review import':compare&&c?'Resolve conflicts':'Data & Storage'} busy={busy} close={close} wide={!!(compare&&c)}>
    <fieldset disabled={busy} className={styles.content}>
    {plan?<><p>From {plan.source==='Guest'?'Guest':'this local account'} → {name} · {owner().slice(0,8)}</p>
      <dl>
        <dt>Garments</dt><dd>{plan.input.garments.length}</dd>
        <dt>Original / processed images</dt><dd>{plan.originals} / {plan.processed}</dd>
        <dt>Personal favorites</dt><dd>{plan.input.favorites.filter(f=>f.source==='personal').length}</dd>
        <dt>Personal journal</dt><dd>{plan.input.journal.filter(e=>e.source==='personal').length}</dd>
        <dt>Preferences</dt><dd>{Object.keys(plan.prefs).length}</dd>
        <dt>New images · estimate</dt><dd>{capacity(plan.extra)}</dd>
        <dt>Duplicates</dt><dd>{plan.duplicates}</dd><dt>Conflicts</dt><dd>{plan.conflicts+plan.skipped}</dd>
        <dt>Operations</dt><dd>{plan.jobs.length}</dd>
      </dl>
      <p>{Object.keys(plan.prefs).map(k=>k==='dwear.collection'?'Collection':'Weather & comfort').join(' · ')||'No settings selected'}</p>
      <p>Only personal items and available settings (collection, weather including saved location). Source collection retained. {plan.skipped} overlapping or incomplete entries excluded. Demo outfits stay local.</p>
      <label><input type="checkbox" checked={consent} onChange={e=>agree(e.target.checked)}/> Import to {name}{plan.cloud?cloudAvailable()?' and sync to DWear Cloud':(localMock?' and sync to the local simulator':' and sync to the isolated test project'):' on this device only'}.</label>
      <div className={styles.buttons}><button onClick={back}>Cancel</button>
      <button className={css.primary} disabled={!consent||(!plan.jobs.length&&plan.guest)} onClick={()=>run(async()=>{await commitImport(plan,consent);back()})}>Import collection</button></div>
    </>:syncEnabled()&&!paused()&&compare&&c?<><Compare c={c} items={info!.data.garments}
        choose={choice=>run(async()=>{await resolveConflict(c,choice);back()})}/>
        <button className={css.secondary} onClick={back}>Decide later</button></>:<>
      <p>Account · {name}<br/>Sync status · {paused()?'Paused':syncEnabled()?state.phase:'Not enabled'}
        {syncEnabled()&&<><br/>Last synced · {state.last?new Date(state.last).toLocaleString():'Never'}</>}</p>
      {cloudAvailable()&&(!syncEnabled()||paused()?<section className={styles.cloud}>
        <strong>{paused()?'Resume Cloud Sync':'Cloud Sync'}</strong>
        <p>Sync clothing, original and edited photos, favorites, journal and settings, including your saved weather location.</p>
        <p>{paused()?'Pending changes will be sent when you resume.':'Review existing items before uploading. Guest data stays local.'}</p>
        <label><input type="checkbox" checked={allow} onChange={e=>setAllow(e.target.checked)}/> Allow automatic sync on this device.</label>
        <button className={css.primary} disabled={!allow||!navigator.onLine}
          onClick={()=>run(async()=>setCloudConsent('enabled'))}>{paused()?'Resume sync':'Enable Cloud Sync'}</button>
      </section>:<section className={styles.cloud}>
        <button className={css.secondary} onClick={()=>run(async()=>setCloudConsent('paused'))}>Pause sync</button>
        <small>Edits stay queued until you resume. Cloud copies are retained.</small>
      </section>)}
      {syncEnabled()&&!paused()&&!legacy&&<button className={css.secondary} disabled={!navigator.onLine||state.phase==='Syncing…'} onClick={syncNow}>Sync now</button>}
      {m&&<div className={styles.progress} role="status">
        <strong>{m.finished?'Import complete':m.paused?'Import paused':m.failure&&state.phase==='Sync needs attention'?'Import needs attention':'Import in progress'}</strong>
        <progress max={m.total||1} value={m.finished?m.total||1:m.done}/>
        {m.done} completed · {m.total-m.done-(m.inFlight?1:0)} waiting · {m.inFlight?1:0} to verify
        {m.failure&&state.phase==='Sync needs attention'&&<p>{m.failure}</p>}
        {!m.finished&&!paused()&&<button className={css.secondary} onClick={()=>run(()=>pauseImport(m.id,!m.paused))}>{m.paused?'Resume import':'Cancel remaining'}</button>}
        {m.paused&&<p>Already uploaded items stay in place. Sync is paused until you resume.</p>}
      </div>}
      {m&&<button onClick={()=>run(()=>downloadRecovery(m.id))}>Export pre-import backup</button>}
      {c&&syncEnabled()&&!paused()&&<button className={css.primary} onClick={()=>show(true)}>Resolve conflicts</button>}
      {info&&<Summary info={info}/>}
      {account()&&!paused()&&info&&(!cloudAvailable()||legacy||!!info.guest)&&(!m||m.finished)&&!c&&<>
        <strong>Import local wardrobe</strong>
        <p>{legacy?'Review your local account before syncing.':info.guest?'Guest collection found.':'No Guest pieces found.'} Nothing moves without approval.</p>
        <div className={styles.buttons}><button className={css.secondary} onClick={()=>run(async()=>preview(await review(legacy?'Account':'Guest')))}>Review import</button>
        <button onClick={close}>Keep local for now</button></div>
      </>}
      <button className={css.primary} onClick={backup}>Backup & Restore</button>
    </>}
    {busy&&<p role="status">Checking and saving…</p>}
    {error&&<p role="alert">{error}</p>}
    </fieldset>
  </Dialog>
}
