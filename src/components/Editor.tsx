import { useEffect, useRef, useState, type FormEvent } from 'react'
import { categories, defaults, type Details, type Group, type Piece } from '../data/wardrobe'
import { storageMessage, type Photos } from '../data/storage'
import { PhotoEditor } from './PhotoEditor'
import { Icon } from './Icon'
import { Photo, useBlobUrl } from './Photo'
import styles from './Editor.module.css'
import panel from './Panel.module.css'

type Props = {
  current?: Piece
  category: Group
  close: () => void
  save: (details: Details, photos?: Photos) => Promise<void>
  remove: () => Promise<void>
}

export function Editor({ current, category, close, save, remove }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [details, setDetails] = useState<Details>(() => {
    if (!current) return defaults(category)
    const { name, category: group, subcategory, color, tags, warmth, sleeve, status } = current
    return { name, category: group, subcategory, color, tags, warmth, sleeve, status }
  })
  const [tags, setTags] = useState(details.tags.join(', '))
  const [step, setStep] = useState(current ? 'details' : 'photo')
  const [photos, setPhotos] = useState<Photos>()
  const preview = useBlobUrl(photos?.processed)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState<'delete' | 'discard'>()
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  useEffect(() => {
    if (dialog.current) dialog.current.scrollTop = 0
  }, [step, confirm])
  function exit() {
    if (busy) return
    if (confirm) setConfirm(undefined)
    else if (dirty) setConfirm('discard')
    else close()
  }
  function update(patch: Partial<Details>) {
    setDirty(true)
    setDetails(prev => ({ ...prev, ...patch }))
  }
  async function perform(deleting: boolean) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (deleting) await remove()
      else await save({ ...details,
        name: details.name.trim() || details.subcategory.trim() || 'New ' + details.category.toLowerCase(),
        color: details.color.trim(), subcategory: details.subcategory.trim(),
        tags: [...new Set(tags.split(/[,，]/).map(t => t.trim()).filter(Boolean))],
      }, photos)
    } catch (err) {
      setError(storageMessage(err, deleting ? 'delete this piece' : 'save this piece'))
      setConfirm(undefined)
      setBusy(false)
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (step === 'details' && !confirm) void perform(false)
  }
  return <dialog ref={dialog} className={panel.dialog + ' ' + styles.editor} aria-labelledby="editor-title"
    onCancel={e => { e.preventDefault(); exit() }} onClick={e => { if (e.target === e.currentTarget) exit() }}>
    <div className={styles.inner}>
      <div className={panel.head}>
        <h2 id="editor-title">{confirm ? confirm === 'delete' ? 'Delete piece?' : 'Discard changes?' : current ? 'Edit clothing' : step === 'photo' ? 'Add clothing' : 'Clothing details'}</h2>
        <button type="button" className="icon" disabled={busy} onClick={exit} aria-label="Close"><Icon name="close"/></button>
      </div>
      {confirm && <>
        <p className={styles.warning}>{confirm === 'delete' ? 'Remove “' + current?.name + '” permanently? Journal entries keep their saved images. Favorites using this piece will become unavailable.' : 'Your changes have not been saved.'}</p>
        <div className={styles.footer}>
          <button type="button" disabled={busy} onClick={exit}>Cancel</button>
          <button type="button" disabled={busy} className={styles.primary} onClick={() => confirm === 'delete' ? void perform(true) : close()}>
            {confirm === 'delete' ? 'Delete' : 'Discard'}
          </button>
        </div>
      </>}
      <div hidden={!!confirm || step !== 'photo'}>
        {!current && <PhotoEditor markDirty={() => setDirty(true)} next={next => { setPhotos(next); setStep('details') }}/>}
      </div>
      {step === 'details' && !confirm && <form className={styles.form} onSubmit={submit} onChange={() => setDirty(true)}>
        <fieldset disabled={busy}>
          <div className={styles.summary}>
            {current ? <Photo piece={current}/> : <img alt="New clothing" src={preview}/>}
            <label>Name<input maxLength={60} placeholder="e.g. Linen shirt" value={details.name} onChange={e => update({ name: e.target.value })}/></label>
          </div>
          <div className={styles.fields}>
            <label>Category<select value={details.category} onChange={e => {
              const group = e.target.value as Group
              update({ category: group, sleeve: defaults(group).sleeve })
            }}>{categories.slice(1).map(c => <option key={c}>{c}</option>)}</select></label>
            <label>Subcategory<input maxLength={40} value={details.subcategory} placeholder="Optional" onChange={e => update({ subcategory: e.target.value })}/></label>
            <label>Color<input maxLength={32} value={details.color} placeholder="Optional" onChange={e => update({ color: e.target.value })}/></label>
            <label>Status<select value={details.status} onChange={e => update({ status: e.target.value as Details['status'] })}><option>Available</option><option>Laundry</option></select></label>
            <label>Warmth<select value={details.warmth} onChange={e => update({ warmth: e.target.value as Details['warmth'] })}><option>Light</option><option>Medium</option><option>Heavy</option></select></label>
            <label>Sleeve length<select value={details.sleeve} disabled={details.category === 'Shoes' || details.category === 'Bottoms'} onChange={e => update({ sleeve: e.target.value })}>
              {['Unspecified','Sleeveless','Short','Three-quarter','Long','N/A'].map(s => <option key={s}>{s}</option>)}
            </select></label>
          </div>
          <label>Tags<input maxLength={160} placeholder="Work, weekend, casual" value={tags} onChange={e => setTags(e.target.value)}/></label>
          <p className={styles.note}>Saved only in this browser. Clearing site data removes your wardrobe.</p>
          {error && <p role="alert">{error}</p>}
          <div className={styles.footer}>
            {current ? <button type="button" className={styles.danger} onClick={() => setConfirm('delete')}>Delete piece</button> :
              <button type="button" onClick={() => setStep('photo')}>Back</button>}
            <button type="submit" className={styles.primary}>{busy ? 'Saving…' : current ? 'Save changes' : 'Save to wardrobe'}</button>
          </div>
        </fieldset>
      </form>}
    </div>
  </dialog>
}
