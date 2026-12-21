import { scoped, account } from '../auth/session'
import { useRef, useState } from 'react'
import { compareData, capacity } from '../sync/migrate'
import { readData, exportBackup, inspectBackup, restoreBackup } from '../data/backup'
import { localDay } from '../data/history'
import { storageMessage } from '../data/storage'
import { Dialog } from './Dialog'
import css from './Records.module.css'

export function Backup({close}: {close:()=>void}) {
  const picker=useRef<HTMLInputElement>(null)
  const [data,setData]=useState<Awaited<ReturnType<typeof inspectBackup>>>()
  const [stats,summary]=useState<ReturnType<typeof compareData>>()
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  const [error,setError]=useState('')
  const [confirm,setConfirm]=useState(false)
  async function run(task:()=>Promise<void>) {
    setBusy(true);setError('');setStatus('')
    try { await task() }
    catch(err) {
      setError(err instanceof SyntaxError || err instanceof TypeError ? 'Invalid data. Check your file and storage access.' : storageMessage(err,'complete this operation'))
      setConfirm(false); setStatus('')
    } finally { setBusy(false) }
  }
  async function download() {
    const blob=await exportBackup(setStatus)
    const url=URL.createObjectURL(blob)
    try {
      const a=document.createElement('a')
      a.href=url
      a.download='DWear-backup-'+localDay()+'.dwear'
      document.body.append(a)
      a.click()
      a.remove()
      setStatus('Backup created. Check your downloads for the .dwear file.')
    } finally { setTimeout(()=>URL.revokeObjectURL(url),60000) }
  }
  async function load(file: File) {
    setData(undefined)
    const result=await inspectBackup(file,setStatus)
    summary(compareData(result,await readData()))
    setData(result)
    setStatus('Backup verified')
  }
  async function replace() {
    if(!data)return
    setStatus('Restoring…')
    await restoreBackup(data)
    try { sessionStorage.setItem(scoped('dwear.restored'),'yes') } catch { /* Reload the committed state. */ }
    location.reload()
  }
  return <Dialog title={confirm?'Replace all data?':'Data & Backup'} busy={busy} close={close}>
    {confirm ? <p>You will replace all clothing, photos, favorites, journal entries and settings in this browser. This cannot be undone. Save a backup first.</p> : <>
      <p>{account()?'This account only.':'Guest data only.'} One local file includes original photos, outfits, journal and settings, including your saved weather location. Keep it private. The file is not encrypted.</p>
      <button className={css.primary} onClick={()=>run(download)} disabled={busy}>Export backup</button>
      <h3>Restore from a file</h3>
      <p>Choose a .dwear backup up to 1 GiB. Restoring replaces all current data. Nothing is uploaded.</p>
      <input hidden ref={picker} type="file" aria-label="Backup file" accept=".dwear,application/octet-stream"
        onChange={e=>{
          const file=e.target.files?.[0]
          if(file)void run(()=>load(file))
          e.target.value=''
        }}/>
      <button className={css.secondary} disabled={busy} onClick={()=>picker.current?.click()}>Choose backup</button>
    </>}
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
    {data && <>
      {stats&&<p>Format {data.format} · Verified owner → {account()?.name??'Guest'} · {capacity(stats.bytes)} images · {capacity(stats.extra)} new · {stats.duplicates} duplicates · {stats.conflicts} conflicts. {account()?'Local replacement only. Sync requires separate review.':''}</p>}
      <div className={css.totals}>
        {['Garments','Images','Favorites','Entries'].map((label,i)=><span key={label}>
          <b>{[data.garments.length,data.blobs.size,data.favorites.length,data.journal.length][i]}</b>{label}</span>)}
      </div>
      <div className={css.actions}>
        <button disabled={busy} onClick={()=>confirm?setConfirm(false):close()}>Cancel</button>
        <button disabled={busy} className={css.primary} onClick={()=>confirm?run(replace):setConfirm(true)}>{confirm?'Replace all data':'Review restore'}</button>
      </div>
    </>}
  </Dialog>
}
