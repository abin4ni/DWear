import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { acceptPhotos, backgroundError, decode, full, renderPhoto, type Crop } from '../images/process'
import { useBlobUrl } from './Photo'
import { CropBox } from './CropBox'
import { Icon } from './Icon'
import styles from './Editor.module.css'

export type PhotoDraft = {
  source?: { original: File; canvas: HTMLCanvasElement }
  crop: Crop
  tolerance: number
  processed?: Blob
  processing: boolean
  loading: boolean
  warning: string
}

export const initialPhotoDraft: PhotoDraft = {
  crop: full,
  tolerance: 0,
  processing: false,
  loading: false,
  warning: '',
}

export function usePhotoDraft(markDirty: () => void) {
  const [draft, setDraft] = useState<PhotoDraft>(initialPhotoDraft)
  const request = useRef(0)
  useEffect(() => () => { request.current++ }, [])

  async function load(file?: File) {
    if (!file) return
    const token = ++request.current
    setDraft(prev => ({ ...prev, loading: true, warning: '' }))
    try {
      const canvas = await decode(file)
      if (request.current !== token) return
      markDirty()
      setDraft({
        source: { original: file, canvas },
        crop: full,
        tolerance: 0,
        processed: undefined,
        processing: true,
        loading: false,
        warning: '',
      })
    } catch (error) {
      if (request.current === token) {
        setDraft(prev => ({
          ...prev,
          loading: false,
          warning: error instanceof Error ? error.message : 'Unable to open this image.',
        }))
      }
    }
  }

  useEffect(() => {
    if (!draft.source) return
    const controller = new AbortController()
    setDraft(prev => ({ ...prev, processed: undefined, processing: true }))
    const timer = setTimeout(() => {
      renderPhoto(draft.source!.canvas, draft.crop, draft.tolerance, controller.signal).then(blob => {
        if (!controller.signal.aborted) {
          setDraft(prev => ({ ...prev, processed: blob, processing: false }))
        }
      }).catch(error => {
        if (controller.signal.aborted) return
        if (draft.tolerance) {
          setDraft(prev => ({ ...prev, tolerance: 0, processing: false, warning: backgroundError }))
        } else {
          setDraft(prev => ({
            ...prev,
            processing: false,
            warning: error instanceof Error ? error.message : 'Try another photo.',
          }))
        }
      })
    }, draft.tolerance ? 140 : 0)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [draft.source, draft.crop, draft.tolerance])

  function setTolerance(value: number) {
    markDirty()
    setDraft(prev => ({
      ...prev,
      warning: '',
      tolerance: value,
      processed: value !== prev.tolerance ? undefined : prev.processed,
      processing: value !== prev.tolerance ? true : prev.processing,
    }))
  }

  function applyCrop(nextCrop: Crop) {
    markDirty()
    setDraft(prev => {
      const changed = nextCrop.left !== prev.crop.left || nextCrop.top !== prev.crop.top ||
        nextCrop.right !== prev.crop.right || nextCrop.bottom !== prev.crop.bottom
      return {
        ...prev,
        warning: '',
        crop: nextCrop,
        processed: changed ? undefined : prev.processed,
        processing: changed ? true : prev.processing,
      }
    })
  }

  function resetPhoto() {
    markDirty()
    setDraft(prev => {
      const changed = prev.tolerance !== 0 || prev.crop.left !== 0 || prev.crop.top !== 0 ||
        prev.crop.right !== 1 || prev.crop.bottom !== 1
      return {
        ...prev,
        warning: '',
        crop: full,
        tolerance: 0,
        processed: changed ? undefined : prev.processed,
        processing: changed ? true : prev.processing,
      }
    })
  }

  return { draft, load, setTolerance, applyCrop, resetPhoto }
}

type PhotoEditorProps = {
  mode: 'capture' | 'quick' | 'studio'
  draft: PhotoDraft
  onLoad: (file?: File) => void
  onTolerance: (value: number) => void
  onApplyCrop: (crop: Crop) => void
  onReset: () => void
  onOpenStudio?: () => void
  onBackToQuick?: () => void
  onContinueDetails?: () => void
  showControls?: boolean
}

export function PhotoEditor({
  mode, draft, onLoad, onTolerance, onApplyCrop, onReset,
  onOpenStudio, onBackToQuick, onContinueDetails, showControls = true,
}: PhotoEditorProps) {
  const picker = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [view, setView] = useState<'Original' | 'Crop' | 'Result'>('Result')
  const [cropDraft, setCropDraft] = useState<Crop>(draft.crop)
  const original = useBlobUrl(draft.source?.original)
  const result = useBlobUrl(draft.processed)

  useEffect(() => {
    if (mode !== 'studio' && view !== 'Result') setView('Result')
  }, [mode, view])

  function choose(e: ChangeEvent<HTMLInputElement>) {
    onLoad(e.target.files?.[0])
    e.target.value = ''
  }

  const isCropped = draft.crop.left > 0 || draft.crop.top > 0 || draft.crop.right < 1 || draft.crop.bottom < 1
  const statusLabel = draft.loading ? 'Opening photo…' :
    draft.processing ? 'Processing…' :
      view === 'Crop' ? 'Cropping' :
        view === 'Original' ? 'Original' :
          draft.tolerance > 0 ? 'Cutout ready' : isCropped ? 'Cropped' : 'Original'

  return <div className={styles.photoEditor} data-dragging={dragging}
    onDragOver={e => { e.preventDefault(); setDragging(true) }}
    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false) }}
    onDrop={e => { e.preventDefault(); setDragging(false); onLoad(e.dataTransfer.files[0]) }}>
    <input ref={picker} type="file" aria-label="Photo library" accept={acceptPhotos} hidden onChange={choose}/>
    <input ref={camera} type="file" aria-label="Camera photo" accept="image/*" capture="environment" hidden onChange={choose}/>

    {!draft.source ? <div className={styles.capture}>
      <button type="button" className={styles.drop} onClick={() => picker.current?.click()}>
        <Icon name="add" size={28}/>
        <strong>Choose a photo</strong>
        <small>or drop an image here</small>
      </button>
      <p className={styles.hint}>JPEG, PNG, WebP or supported HEIC · up to 25 MB</p>
      <div className={styles.captureActions}>
        <button type="button" className={styles.camera} onClick={() => camera.current?.click()}>
          <Icon name="camera" size={18}/> Take photo
        </button>
      </div>
      {draft.loading && <p className={styles.status} role="status">Opening photo…</p>}
      {draft.warning && <p className={styles.alert} role="alert">{draft.warning}</p>}
      <p className={styles.note}>Photos stay in this browser on this device.</p>
    </div> : <>
      {mode === 'studio' && <div className={styles.tabs} role="group" aria-label="Photo view">
        {(['Original', 'Crop', 'Result'] as const).map(tab =>
          <button key={tab} type="button" aria-pressed={view === tab} onClick={() => {
            if (tab === 'Crop') setCropDraft(draft.crop)
            setView(tab)
          }}>{tab}</button>)}
      </div>}

      <div className={styles.stage} data-cutout={draft.tolerance > 0 && view === 'Result'}>
        {!(mode === 'studio' && view === 'Crop') && <span className={styles.badge} role="status">{statusLabel}</span>}
        {mode === 'studio' && view === 'Crop' && original ?
          <CropBox url={original} crop={cropDraft} change={setCropDraft}/> :
          mode === 'studio' && view === 'Original' ?
            <img alt="Original photo" src={original}/> :
            result ? <img alt="Processed photo" src={result}/> :
              <span className={styles.processing}>{draft.warning ? 'No preview' : 'Processing…'}</span>}
      </div>

      {showControls && (mode === 'studio' && view === 'Crop' ? <div className={styles.controls}>
        <p className={styles.hint}>Drag the corners to crop. Drag inside to move.</p>
        <div className={styles.actions}>
          <button type="button" className={styles.secondaryBtn} onClick={() => setCropDraft(full)}>Reset</button>
          <button className={styles.primary} type="button" onClick={() => {
            onApplyCrop(cropDraft)
            setView('Result')
          }}>Apply crop</button>
        </div>
      </div> : <div className={styles.controls}>
        <div className={styles.background}>
          <label>
            <input type="checkbox" checked={!!draft.tolerance}
              onChange={e => { setView('Result'); onTolerance(e.target.checked ? 36 : 0) }}/>
            <span>Remove background</span>
          </label>
          {mode === 'studio' && draft.tolerance > 0 && <div className={styles.sliderWrap}>
            <input type="range" aria-label="Background tolerance" min="10" max="95"
              value={draft.tolerance} onChange={e => { setView('Result'); onTolerance(Number(e.target.value)) }}/>
            <span>{draft.tolerance}</span>
          </div>}
        </div>

        {mode === 'studio' && <p className={styles.hint}>Best with a plain background. Check Result before saving.</p>}

        <div className={styles.stageTools}>
          <button type="button" className={styles.textBtn} onClick={() => picker.current?.click()}>Replace photo</button>
          <button type="button" className={styles.cameraInline} onClick={() => camera.current?.click()}>
            <Icon name="camera" size={16}/> Take photo
          </button>
          {mode === 'studio' ?
            <button type="button" className={styles.textBtn} onClick={() => { setView('Result'); onReset() }}>Use original</button> :
            onOpenStudio && <button type="button" className={styles.studioLink} onClick={onOpenStudio}>Open Studio Edit</button>}
        </div>

        {draft.loading && <p className={styles.status} role="status">Opening photo…</p>}
        {draft.warning && <p className={styles.alert} role="alert">{draft.warning}</p>}

        {mode === 'studio' && <div className={styles.studioFooter}>
          {onBackToQuick && <button type="button" className={styles.textBtn} onClick={onBackToQuick}>Quick Add</button>}
          {onContinueDetails && <button type="button" className={styles.primary}
            disabled={!draft.processed || draft.loading || draft.processing}
            onClick={onContinueDetails}>Make it yours <Icon name="right" size={15}/></button>}
        </div>}
      </div>)}
    </>}
  </div>
}
