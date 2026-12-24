import { useEffect, useRef, useState, type FormEvent } from 'react'
import { categories, defaults, type Details, type Group, type Piece } from '../data/wardrobe'
import { storageMessage, type Photos } from '../data/storage'
import { PhotoEditor, usePhotoDraft } from './PhotoEditor'
import { Icon } from './Icon'
import { Photo } from './Photo'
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
  const [mode, setMode] = useState<'quick' | 'studio'>('quick')
  const [studioStep, setStudioStep] = useState<'refine' | 'details'>('refine')
  const [moreOpen, setMoreOpen] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState<'delete' | 'discard'>()

  const photo = usePhotoDraft(() => setDirty(true))
  const hasPhoto = !!current || !!photo.draft.source
  const wide = !confirm && hasPhoto

  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])

  useEffect(() => {
    if (dialog.current) dialog.current.scrollTop = 0
  }, [mode, studioStep, confirm, hasPhoto])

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
    if (!deleting && !current && (!photo.draft.source || !photo.draft.processed || photo.draft.processing || photo.draft.loading)) return
    setBusy(true)
    setError('')
    try {
      if (deleting) await remove()
      else {
        const photos: Photos | undefined = current ? undefined :
          { original: photo.draft.source!.original, processed: photo.draft.processed! }
        await save({
          ...details,
          name: details.name.trim() || details.subcategory.trim() || 'New ' + details.category.toLowerCase(),
          color: details.color.trim(),
          subcategory: details.subcategory.trim(),
          tags: [...new Set(tags.split(/[,，]/).map(t => t.trim()).filter(Boolean))],
        }, photos)
      }
    } catch (err) {
      setError(storageMessage(err, deleting ? 'delete this piece' : 'save this piece'))
      setConfirm(undefined)
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!confirm && hasPhoto) void perform(false)
  }

  const title = confirm ?
    (confirm === 'delete' ? 'Delete piece?' : 'Discard changes?') :
    current ? 'Edit clothing' :
      !photo.draft.source ? 'Add clothing' :
        mode === 'studio' ? 'Studio Edit' : 'Quick Add'

  const activeStage = !photo.draft.source ? 0 : mode === 'studio' && studioStep === 'refine' ? 1 : 2
  const canSave = !busy && (!!current || (!!photo.draft.processed && !photo.draft.loading && !photo.draft.processing))

  const showFullDetails = !!current || mode === 'studio' || moreOpen

  const detailsForm = <form className={styles.form} onSubmit={submit} onChange={() => setDirty(true)}>
    <fieldset disabled={busy}>
      <div className={styles.sectionHead}>
        <span className="eyebrow">{current ? 'Garment details' : 'Make it yours'}</span>
        {!current && mode === 'studio' && <button type="button" className={styles.textBtn} onClick={() => setMode('quick')}>Quick Add</button>}
      </div>

      <div className={styles.primaryFields}>
        <label>
          Name
          <input maxLength={60} placeholder="e.g. Linen shirt" value={details.name}
            onChange={e => update({ name: e.target.value })}/>
        </label>
        <div className={styles.twoCol}>
          <label>
            Category
            <select value={details.category} onChange={e => {
              const group = e.target.value as Group
              update({ category: group, sleeve: defaults(group).sleeve })
            }}>
              {categories.slice(1).map(c => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>
            Color
            <input maxLength={32} value={details.color} placeholder="e.g. Ivory, Navy"
              onChange={e => update({ color: e.target.value })}/>
          </label>
        </div>
      </div>

      {!current && mode === 'quick' && <button type="button" className={styles.moreToggle}
        aria-expanded={moreOpen} onClick={() => setMoreOpen(v => !v)}>
        <span>More details</span>
        <Icon name="down" size={16}/>
      </button>}

      {showFullDetails && <div className={styles.morePanel}>
        <div className={styles.fields}>
          <label>
            Subcategory
            <input maxLength={40} value={details.subcategory} placeholder="Optional"
              onChange={e => update({ subcategory: e.target.value })}/>
          </label>
          <label>
            Status
            <select value={details.status} onChange={e => update({ status: e.target.value as Details['status'] })}>
              <option>Available</option><option>Laundry</option>
            </select>
          </label>
          <label>
            Warmth
            <select value={details.warmth} onChange={e => update({ warmth: e.target.value as Details['warmth'] })}>
              <option>Light</option><option>Medium</option><option>Heavy</option>
            </select>
          </label>
          <label>
            Sleeve length
            <select value={details.sleeve} disabled={details.category === 'Shoes' || details.category === 'Bottoms'}
              onChange={e => update({ sleeve: e.target.value })}>
              {['Unspecified', 'Sleeveless', 'Short', 'Three-quarter', 'Long', 'N/A'].map(s => <option key={s}>{s}</option>)}
            </select>
          </label>
        </div>
        <label className={styles.tagsField}>
          Tags
          <input maxLength={160} placeholder="Work, weekend, casual" value={tags}
            onChange={e => { setDirty(true); setTags(e.target.value) }}/>
        </label>
      </div>}

      <p className={styles.note}>Saved locally in this browser. Clearing site data removes your wardrobe.</p>
      {error && <p className={styles.alert} role="alert">{error}</p>}

      <div className={styles.footer}>
        {current ? <button type="button" className={styles.danger} onClick={() => setConfirm('delete')}>Delete piece</button> :
          mode === 'studio' ? <button type="button" className={styles.textBtn} onClick={() => setStudioStep('refine')}>Back to Refine</button> :
            <button type="button" className={styles.textBtn} onClick={exit}>Cancel</button>}
        <button type="submit" className={styles.primary} disabled={!canSave}>
          {busy ? 'Saving…' : current ? 'Save changes' : 'Add to wardrobe'}
        </button>
      </div>
    </fieldset>
  </form>

  return <dialog ref={dialog} className={panel.dialog + ' ' + styles.editor + (wide ? ' ' + styles.wide : '')}
    data-confirm={confirm ? 'true' : undefined}
    aria-labelledby="editor-title"
    onCancel={e => { e.preventDefault(); exit() }}
    onClick={e => { if (e.target === e.currentTarget) exit() }}>
    <div className={styles.inner}>
      <div className={panel.head}>
        <div className={styles.titleBlock}>
          {!confirm && <span className="eyebrow">{current ? 'The Garment Studio' : 'Garment Studio'}</span>}
          <h2 id="editor-title">{title}</h2>
        </div>
        <button type="button" className="icon" disabled={busy} onClick={exit} aria-label="Close"><Icon name="close"/></button>
      </div>

      {!confirm && !current && <ol className={styles.steps} aria-label="Add clothing steps">
        {(['Capture', 'Refine', 'Make it yours'] as const).map((label, i) => (
          <li key={label} data-state={i < activeStage ? 'done' : i === activeStage ? 'active' : 'upcoming'}>
            <span>0{i + 1}</span>{label}
          </li>
        ))}
      </ol>}

      {confirm ? <div className={styles.confirmBody}>
        <p className={styles.warning}>
          {confirm === 'delete' ?
            'Remove “' + current?.name + '” permanently? Journal entries keep their saved images. Favorites using this piece will become unavailable.' :
            'Your changes have not been saved.'}
        </p>
        <div className={styles.footer}>
          <button type="button" className={styles.textBtn} disabled={busy} onClick={exit}>Cancel</button>
          <button type="button" disabled={busy} className={styles.primary}
            onClick={() => confirm === 'delete' ? void perform(true) : close()}>
            {confirm === 'delete' ? 'Delete' : 'Discard'}
          </button>
        </div>
      </div> : current ? <div className={styles.workspace}>
        <div className={styles.existingStage}>
          <div className={styles.stage} data-cutout="false">
            <Photo piece={current}/>
          </div>
          <p className={styles.existingMeta}>
            {[current.category, current.color, current.status].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className={styles.pane}>{detailsForm}</div>
      </div> : !photo.draft.source ? <PhotoEditor
        mode="capture"
        draft={photo.draft}
        onLoad={photo.load}
        onTolerance={photo.setTolerance}
        onApplyCrop={photo.applyCrop}
        onReset={photo.resetPhoto}
      /> : mode === 'quick' ? <div className={styles.workspace}>
        <div className={styles.pane}>
          <PhotoEditor
            mode="quick"
            draft={photo.draft}
            onLoad={photo.load}
            onTolerance={photo.setTolerance}
            onApplyCrop={photo.applyCrop}
            onReset={photo.resetPhoto}
            onOpenStudio={() => { setMode('studio'); setStudioStep('refine') }}
          />
        </div>
        <div className={styles.pane}>{detailsForm}</div>
      </div> : <div className={styles.workspace}>
        <div className={styles.pane}>
          <PhotoEditor
            mode="studio"
            draft={photo.draft}
            onLoad={photo.load}
            onTolerance={photo.setTolerance}
            onApplyCrop={photo.applyCrop}
            onReset={photo.resetPhoto}
            showControls={studioStep === 'refine'}
            onBackToQuick={() => setMode('quick')}
            onContinueDetails={() => setStudioStep('details')}
          />
        </div>
        <div className={styles.pane}>
          {studioStep === 'details' ? detailsForm : <div className={styles.studioAside}>
            <span className="eyebrow">Refine photo</span>
            <h3>Prepare your garment</h3>
            <p>Switch between Original, Crop, and Result to isolate your garment cleanly. Your draft details stay preserved if you return to Quick Add.</p>
            <div className={styles.asideSummary}>
              <div><span>Name</span><strong>{details.name.trim() || 'Not set yet'}</strong></div>
              <div><span>Category</span><strong>{details.category}</strong></div>
              <div><span>Color</span><strong>{details.color.trim() || 'Optional'}</strong></div>
            </div>
            <div className={styles.asideActions}>
              <button type="button" className={styles.secondaryBtn} onClick={() => setMode('quick')}>Back to Quick Add</button>
              <button type="button" className={styles.primary}
                disabled={!photo.draft.processed || photo.draft.loading || photo.draft.processing}
                onClick={() => setStudioStep('details')}>Continue to details <Icon name="right" size={15}/></button>
            </div>
          </div>}
        </div>
      </div>}
    </div>
  </dialog>
}
