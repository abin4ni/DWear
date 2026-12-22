import { sessionSignal, scoped, initialNotice, queueEnabled } from './auth/session'
import { refresh } from './sync/queue'
import { savePreference } from './sync/db'
import { preferenceFailed, startSync } from './sync/controller'
import { Login } from './components/Account'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useWeather } from './weather/useWeather'
import { useStyling } from './data/useStyling'
import { demoPieces, ids, makePool, resolveLook, same, type Look, type Piece } from './data/wardrobe'
import { favoriteKey, localDay, snapshot, type Entry, type Favorite } from './data/history'
import { storageMessage } from './data/storage'
import { RecordEditor } from './components/RecordEditor'
import { DataStorage } from './components/DataStorage'
import { Backup } from './components/Backup'
import { Journal } from './pages/Journal'
import { useWardrobe } from './data/useWardrobe'
import { AppShell } from './components/AppShell'
import { CollectionPage } from './pages/Collection'
import { hashFor, matchPage, pageFor } from './routes'
import { Panel, type PanelName } from './components/Panel'
import { Editor } from './components/Editor'
import type { Collection } from './components/Source'
import { Wardrobe, type Selection } from './pages/Wardrobe'
import { Today } from './pages/Today'
import styles from './App.module.css'

const route = () => pageFor(location.hash)
const preference = 'dwear.collection'
function lastSource(): Collection {
  try { return localStorage.getItem(scoped(preference)) === 'personal' ? 'personal' : 'demo' }
  catch { return 'demo' }
}

export function App() {
  const personal = useWardrobe()
  const [page, setPage] = useState(route)
  const [panel, show] = useState<PanelName | 'add' | 'edit' | 'backup' | 'storage' | 'login'>()
  const addOrigin = useRef<{ hash: string; trigger: HTMLElement | null } | undefined>(undefined)
  function open(next: NonNullable<typeof panel>) {
    if (next === 'add') {
      const trigger = document.activeElement
      addOrigin.current = { hash: location.hash, trigger: trigger instanceof HTMLElement ? trigger : null }
    }
    setAdded(undefined)
    show(next)
  }
  const [source, setSource] = useState(lastSource)
  useEffect(()=>{
    const update=()=>setSource(lastSource())
    window.addEventListener(refresh,update)
    const stop=startSync()
    return ()=>{stop?.();window.removeEventListener(refresh,update)}
  },[])
  const [selection, setSelection] = useState<Selection>({ category: 'All' })
  const weather = useWeather()
  const [wear,setWear] = useState<Entry>()
  const [saving,setSaving] = useState(false)
  const [message,setMessage] = useState(initialNotice)
  const [added, setAdded] = useState<Piece>()
  const stars = personal.favorites.filter(f=>f.source===source).sort((a,b)=>b.date.localeCompare(a.date))
  const pieces = source === 'demo' ? demoPieces : personal.items
  const pool = useMemo(() => makePool(pieces), [pieces])
  const styling = useStyling(pool, source, weather, page === 'Today')
  const { look } = styling
  const favorites = stars.map(f => resolveLook(pool, f.ref)).filter((l): l is Look => !!l)
  const saved = look ? stars.some(star => same(star.ref, ids(look))) : false
  async function star(row:Favorite,remove:boolean) {
    if (saving) return
    setSaving(true)
    try { await personal.star(row,remove) }
    catch(err) { setMessage(storageMessage(err,'update favorites')) }
    finally { setSaving(false) }
  }
  useEffect(()=>{
    try {
      if(sessionStorage.getItem(scoped('dwear.restored'))) {
        sessionStorage.removeItem(scoped('dwear.restored'))
        setMessage('Backup restored.')
      }
    } catch { /* Optional notification */ }
  },[])
  useEffect(()=>{
    if(!message) return
    const timer=setTimeout(()=>setMessage(''),5000)
    return ()=>clearTimeout(timer)
  },[message])
  useEffect(() => {
    if (!added) return
    const timer = setTimeout(() => setAdded(undefined), 8000)
    return () => clearTimeout(timer)
  }, [added])
  const editingId = useRef<string | undefined>(undefined)
  const editing = panel === 'edit' ? personal.items.find(p => p.id === editingId.current) : undefined
  useEffect(() => {
    if (panel === 'edit' && !editing) show(undefined)
  }, [panel, editing])
  function close() {
    const origin = addOrigin.current
    addOrigin.current = undefined
    show(undefined)
    if (origin) {
      if (location.hash !== origin.hash) history.replaceState(null, '', location.pathname + origin.hash)
      requestAnimationFrame(() => {
        if (origin.trigger?.isConnected) origin.trigger.focus({preventScroll: true})
        else document.querySelector<HTMLButtonElement>('header [aria-label="Add clothing"]')?.focus({preventScroll: true})
      })
    }
  }
  function switchTo(next: Collection) {
    if (next === source) return
    setSource(next)
    setSelection({ category: 'All' })
    if(queueEnabled())void savePreference(preference,next).catch(preferenceFailed)
    else try { localStorage.setItem(scoped(preference), next) } catch { /* Browsing still works without preferences. */ }
  }
  function choose(next: Look) {
    styling.recall(next)
    close()
    location.hash = hashFor('Today')
  }
  function wearAgain(entry: Entry) {
    if (sessionSignal.aborted || personal.loading || personal.error || source !== entry.source ||
        !personal.journal.includes(entry)) return
    const current = resolveLook(pool, ids(entry.outfit), entry.outfit.top.category === 'Outerwear')
    if (!current) return
    styling.recall(current, 'journal')
    location.hash = hashFor('Today')
  }
  function focus(piece: Piece) {
    setSelection({ category: 'All', id: piece.id })
    close()
    location.hash = hashFor('Wardrobe')
  }
  function edit(piece: Piece) {
    if (!piece.demo) {
      setSelection({ ...selection, id: piece.id })
      editingId.current = piece.id
      show('edit')
    }
  }
  function stylePiece(id: string, from: Collection) {
    // Consume the request in the current owner document. Never put garment IDs in a URL.
    if (sessionSignal.aborted || from !== source) return
    const piece = pieces.find(p => p.id === id && p.demo === (from === 'demo'))
    if (!piece || piece.status !== 'Available') {
      setMessage('This piece is unavailable. Check your wardrobe.')
      return
    }
    styling.specify(piece)
    location.hash = hashFor('Today')
  }
  useEffect(() => {
    // Leave an open editor mounted during browser back/forward navigation.
    const navigate = () => {
      if (addOrigin.current) return
      // Initial OAuth callbacks are processed by bootstrap before App mounts.
      if (location.hash && !matchPage(location.hash) && !/[=&]/.test(location.hash)) {
        history.replaceState(null, '', hashFor('Today'))
      }
      setPage(route())
      show(open => open === 'add' || open === 'edit' ? open : undefined)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => { document.title = 'DWear · ' + page }, [page])
  const controls = {
    source, change: switchTo, pool, styling, onAdd: () => open('add'),
    loading: source === 'personal' && personal.loading,
    error: source === 'personal' ? personal.error : '', retry: personal.retry,
  }
  return <>
    <AppShell page={page} open={open}>
      {page === 'Wardrobe' && <Wardrobe key={source} {...controls} pieces={pieces} selection={selection} onChange={setSelection} edit={edit} stylePiece={stylePiece} entries={personal.journal}/>}
      {page === 'Today' && <Today key={source} {...controls} view={focus} chosen={personal.journal.find(e=>e.date===styling.date)} weather={weather} saved={saved}
        pending={saving || personal.loading || !!personal.error}
        onWear={() => {
          if(look) setWear(snapshot(localDay(),look,weather.settings.mode==='Manual'||weather.current?weather.settings:null))
        }}
        toggleSaved={() => {
          if (!look) return
          const ref=ids(look)
          void star({key:favoriteKey(source,ref),source,ref,date:localDay()},saved)
        }}/>}
      {page === 'Collection' && <CollectionPage items={personal.items} source={source} change={switchTo}
        favorites={stars} view={focus} locked={!!styling.locks.length}
        choose={choose} remove={f=>void star(f,true)} busy={saving}
        error={personal.error} retry={personal.retry} loading={personal.loading}/>}
      {page === 'Journal' && <Journal items={personal.items} entries={personal.journal} log={personal.log}
        source={source} switchTo={switchTo} wearAgain={wearAgain} locked={!!styling.locks.length}
        view={(piece,from)=>{
          if (sessionSignal.aborted || personal.loading || personal.error) return
          const current=(from==='demo'?demoPieces:personal.items).find(p=>p.id===piece.id && p.demo===(from==='demo'))
          if(current){ switchTo(from); focus(current) }
        }}
        error={personal.error} retry={personal.retry} loading={personal.loading}/>}
    </AppShell>
    {wear && <RecordEditor wear entry={wear} previous={personal.journal.find(e=>e.date===wear.date)} pieces={pieces}
      close={()=>setWear(undefined)} save={async (previous,next)=>{ await personal.log(previous,next); setMessage('Saved locally to Journal.') }}/>}
    {added && !message && <div role="status" className={styles.toast}>
      Saved locally to My Wardrobe. <button onClick={() => {
        switchTo('personal')
        focus(added)
        setAdded(undefined)
      }}>View piece →</button>
    </div>}
    {message && <button className={styles.toast} role="status" onClick={()=>setMessage('')}>{message}</button>}
    {panel === 'login' ? <Login close={close} hasData={!!(personal.items.length||personal.journal.length||personal.favorites.length||personal.error||personal.loading)}/> : panel === 'storage' ? <DataStorage close={close} backup={()=>show('backup')}/> : panel === 'backup' ? <Backup close={close}/> : panel === 'edit' && !editing ? null : panel === 'add' || panel === 'edit' ? <Editor current={editing} close={close}
      category={selection.category === 'All' ? 'Tops' : selection.category}
      save={async (details, photos) => {
        const item = await personal.save(details, editing, photos)
        if (!editing && page === 'Wardrobe') {
          switchTo('personal')
          setSelection({ category: 'All', id: item.id })
        }
        if (!editing) {
          setMessage('')
          setAdded(item)
        }
        close()
      }}
      remove={async () => {
        if (!editing) return
        await personal.remove(editing)
        close()
      }}/> : panel && <Panel key={panel} name={panel} pieces={pieces} source={source} show={open}
        close={close} unavailable={stars.length-favorites.length} favorites={favorites} choose={i => choose(favorites[i])} select={focus}/>}
  </>
}
