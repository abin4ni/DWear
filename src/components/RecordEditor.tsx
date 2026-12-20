import { useState } from 'react'
import { formatDate, localDay, parts, snapshot, type Entry } from '../data/history'
import { makePool, type Look, type Piece } from '../data/wardrobe'
import { storageMessage } from '../data/storage'
import { Photo } from './Photo'
import { Dialog } from './Dialog'
import css from './Records.module.css'

type Props = {
  entry: Entry; previous?: Entry; wear?: boolean; pieces: Piece[]
  close: ()=>void; save: (previous?: Entry,next?: Entry)=>Promise<void>
}
export function RecordEditor({entry,previous,wear,pieces,close,save}:Props) {
  const [look,setLook]=useState(entry.outfit)
  const [deleting,setDeleting]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const pool=makePool(pieces)
  const temp=entry.weather?.mode==='Auto'?entry.weather.auto:entry.weather?.manual
  async function commit() {
    setBusy(true);setError('')
    try {
      if(wear && localDay()!==entry.date) throw new Error('The date changed. Close this window and try again.')
      await save(previous,deleting?undefined:snapshot(entry.date,look,entry.weather,previous))
      close()
    } catch(err) { setError(storageMessage(err,'save this entry'));setBusy(false) }
  }
  const title=deleting?'Delete entry?':!wear?'Edit entry':previous?'Update today’s look?':'Wear today'
  return <Dialog title={title} close={close} busy={busy} dirty={!wear && look!==entry.outfit}>
    <p>{formatDate(entry.date)} · {entry.source==='demo'?'Demo Collection':'My Wardrobe'}</p>
    {deleting ? <p>This removes one journal entry and permanently deletes any photos only this entry uses. Your current wardrobe and other dates stay unchanged.</p> : <>
      {wear && previous && <p>This replaces today’s {previous.source} entry and releases any photos used only by that entry.</p>}
      {!wear && look!==entry.outfit && <p>Saving releases any photos used only by the pieces you removed from this entry.</p>}
      {parts.map(part=>{
        const p=look[part]
        if(wear && !p)return null
        const required=part==='top'||part==='bottom'
        const options=pool[part].filter(item=>item.id!==p?.id && (part!=='outerwear'||look.top.category!=='Outerwear'))
        if(p) options.unshift(p)
        return <div className={css.piece} key={part}>
          {p?<Photo piece={p} alt=""/>:<span/>}
          <label>{part}
            {wear?<strong>{p?.name}</strong>:<select value={p?.id||''} disabled={busy} onChange={e=>{
              const next=options.find(item=>item.id===e.target.value)
              const edited={...look,[part]:next} as Look
              if(edited.top.category==='Outerwear') delete edited.outerwear
              setLook(edited)
            }}>
              {!required && <option value="">None</option>}
              {options.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
            </select>}
          </label>
        </div>
      })}
      {entry.weather && temp && <p>{entry.weather.mode} · {Math.round(temp.low)}° – {Math.round(temp.high)}°C · {entry.weather.offset>0?'+':''}{entry.weather.offset}°C comfort adjustment</p>}
    </>}
    {error && <p role="alert">{error}</p>}
    <div className={css.actions}>
      {wear?<button onClick={close} disabled={busy}>Cancel</button>:
        <button disabled={busy} className={css.danger} onClick={()=>setDeleting(!deleting)}>{deleting?'Cancel':'Delete entry'}</button>}
      <button className={css.primary} disabled={busy} onClick={commit}>
        {deleting?'Delete permanently':!wear?'Save changes':previous?'Update entry':'Confirm wear'}
      </button>
    </div>
  </Dialog>
}
