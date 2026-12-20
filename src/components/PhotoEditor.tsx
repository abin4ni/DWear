import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import type { Photos } from '../data/storage'
import { acceptPhotos, backgroundError, decode, full, renderPhoto } from '../images/process'
import { useBlobUrl } from './Photo'
import { CropBox } from './CropBox'
import { Icon } from './Icon'
import styles from './Editor.module.css'

export function PhotoEditor({ next, markDirty }: { next: (photos: Photos) => void; markDirty: () => void }) {
  const picker = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  const [source, setSource] = useState<{ original: File; canvas: HTMLCanvasElement }>()
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [crop, setCrop] = useState(full)
  const [draft, setDraft] = useState(full)
  const [view, setView] = useState<'Original' | 'Crop' | 'Result'>('Result')
  const [tolerance, setTolerance] = useState(0)
  const [warning, warn] = useState('')
  const [processed, setProcessed] = useState<Blob>()
  const original = useBlobUrl(source?.original)
  const result = useBlobUrl(processed)
  useEffect(() => () => { request.current++ }, [])

  async function load(file?: File) {
    if (!file) return
    const token = ++request.current
    setLoading(true)
    warn('')
    try {
      const canvas = await decode(file)
      if (request.current !== token) return
      markDirty()
      setSource({ original: file, canvas })
      setTolerance(0)
      setCrop(full)
      setView('Result')
      setProcessed(undefined)
    } catch (error) {
      if (request.current === token) warn(error instanceof Error ? error.message : 'Unable to open this image.')
    } finally {
      if (request.current === token) setLoading(false)
    }
  }
  function choose(e: ChangeEvent<HTMLInputElement>) {
    void load(e.target.files?.[0])
    e.target.value = ''
  }
  useEffect(() => {
    if (!source) return
    const controller = new AbortController()
    setProcessed(undefined)
    const timer = setTimeout(() => {
      renderPhoto(source.canvas, crop, tolerance, controller.signal).then(blob => {
        if (!controller.signal.aborted) setProcessed(blob)
      }).catch(error => {
        if (controller.signal.aborted) return
        if (tolerance) {
          warn(backgroundError)
          setTolerance(0)
        } else warn(error instanceof Error ? error.message : 'Try another photo.')
      })
    }, tolerance ? 140 : 0)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [source, crop, tolerance])
  function adjust(value: number) {
    warn('')
    setView('Result')
    if (value !== tolerance) setProcessed(undefined)
    setTolerance(value)
  }

  return <div className={styles.photoEditor} data-dragging={dragging}
    onDragOver={e => { e.preventDefault(); setDragging(true) }}
    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false) }}
    onDrop={e => { e.preventDefault(); setDragging(false); void load(e.dataTransfer.files[0]) }}>
    <input ref={picker} type="file" aria-label="Photo library" accept={acceptPhotos} hidden onChange={choose}/>
    <input ref={camera} type="file" aria-label="Camera photo" accept="image/*" capture="environment" hidden onChange={choose}/>
    {!source ? <>
      <button type="button" className={styles.drop} onClick={() => picker.current?.click()}>
        <Icon name="add" size={30}/><strong>Choose a photo</strong>
        <small>or drop an image here</small>
      </button>
      <p className={styles.hint}>JPEG, PNG, WebP or supported HEIC · up to 25 MB</p>
    </> : <>
      <div className={styles.tabs} role="group" aria-label="Photo view">
        {(['Original','Crop','Result'] as const).map(mode =>
          <button key={mode} type="button" aria-pressed={view === mode} onClick={() => {
            if (mode === 'Crop') setDraft(crop)
            setView(mode)
          }}>{mode}</button>)}
      </div>
      <div className={styles.stage}>
        {view === 'Crop' && original ? <CropBox url={original} crop={draft} change={setDraft}/> :
          view === 'Original' ? <img alt="Original photo" src={original}/> :
            result ? <img alt="Processed photo" src={result}/> : <span>{warning ? 'No preview' : 'Processing…'}</span>}
      </div>
      {view === 'Crop' ? <>
        <p className={styles.hint}>Drag the corners to crop. Drag inside to move.</p>
        <div className={styles.actions}>
          <button type="button" onClick={() => setDraft(full)}>Reset</button>
          <button className={styles.primary} type="button" onClick={() => {
            if (draft !== crop) setProcessed(undefined)
            setCrop(draft); setView('Result'); warn('')
          }}>Apply crop</button>
        </div>
      </> : <>
        <div className={styles.background}>
          <label><input type="checkbox" checked={!!tolerance} onChange={e => adjust(e.target.checked ? 36 : 0)}/> Remove background</label>
          {tolerance > 0 && <input type="range" aria-label="Background tolerance" min="10" max="95" value={tolerance} onChange={e => adjust(Number(e.target.value))}/>}
        </div>
        <p className={styles.hint}>Best with a plain background. Check Result before saving.</p>
        <div className={styles.actions}>
          <button type="button" onClick={() => picker.current?.click()}>Replace photo</button>
          <button type="button" onClick={() => { setCrop(full); adjust(0) }}>Use original</button>
        </div>
      </>}
    </>}
    {loading && <p role="status">Opening photo…</p>}
    {warning && <p role="alert">{warning}</p>}
    {view !== 'Crop' && <div className={styles.footer}>
      <button type="button" className={styles.camera} onClick={() => camera.current?.click()}><Icon name="camera" size={18}/> Take photo</button>
      {source && <button type="button" className={styles.primary} disabled={!processed || loading}
        onClick={() => { if (processed) next({ original: source.original, processed }) }}>Next <Icon name="right" size={15}/></button>}
    </div>}
    {!source && <p className={styles.note}>Photos stay in this browser on this device.</p>}
  </div>
}
