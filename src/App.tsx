import { scoped, initialNotice, queueEnabled } from './auth/session'
import { refresh } from './sync/queue'
import { savePreference } from './sync/db'
import { preferenceFailed, startSync } from './sync/controller'
import { Login } from './components/Account'
import { useEffect, useState } from 'react'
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
import { Icon } from './components/Icon'
import { Panel, type PanelName } from './components/Panel'
import { Editor } from './components/Editor'
import type { Collection } from './components/Source'
import { Wardrobe, type Selection } from './pages/Wardrobe'
import { Today } from './pages/Today'
import styles from './App.module.css'

const pages = ['Today', 'Wardrobe', 'Journal'] as const
const route = () => pages.find(page => '#/' + page.toLowerCase() === location.hash) ?? 'Wardrobe'
const preference = 'dwear.collection'
function lastSource(): Collection {
  try { return localStorage.getItem(scoped(preference)) === 'personal' ? 'personal' : 'demo' }
  catch { return 'demo' }
}

export function App() {
  const personal = useWardrobe()
  const [page, setPage] = useState(route)
  const [panel, show] = useState<PanelName | 'add' | 'edit' | 'backup' | 'storage' | 'login'>()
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
  const stars = personal.favorites.filter(f=>f.source===source).sort((a,b)=>b.date.localeCompare(a.date))
  const pieces = source === 'demo' ? demoPieces : personal.items
  const pool = makePool(pieces)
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
  const editing = panel === 'edit' ? personal.items.find(p => p.id === selection.id) : undefined
  const close = () => show(undefined)
  function switchTo(next: Collection) {
    if (next === source) return
    setSource(next)
    setSelection({ category: 'All' })
    styling.reset()
    if(queueEnabled())void savePreference(preference,next).catch(preferenceFailed)
    else try { localStorage.setItem(scoped(preference), next) } catch { /* Browsing still works without preferences. */ }
  }
  function choose(next: Look) {
    styling.recall(next)
    close()
    location.hash = '/today'
  }
  function focus(piece: Piece) {
    setSelection({ category: 'All', id: piece.id })
    close()
    location.hash = '/wardrobe'
  }
  function edit(piece: Piece) {
    if (!piece.demo) {
      setSelection({ ...selection, id: piece.id })
      show('edit')
    }
  }
  function forget(id: string) {
    styling.forget(id)
  }
  useEffect(() => {
    // Leave an open editor mounted during browser back/forward navigation.
    const navigate = () => {
      setPage(route())
      show(open => open === 'add' || open === 'edit' ? open : undefined)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => { document.title = 'DWear · ' + page }, [page])
  const controls = {
    source, change: switchTo, pool, styling, onAdd: () => show('add'),
    loading: source === 'personal' && personal.loading,
    error: source === 'personal' ? personal.error : '', retry: personal.retry,
  }
  return <>
    <header className={styles.header}>
      <a className={styles.brand} href="#/wardrobe" aria-label="DWear home">
        <img src={import.meta.env.BASE_URL + 'brand/dwear.png'} alt="DWear" width="940" height="256"/>
      </a>
      <nav aria-label="Main">
        {pages.map(p => <a href={'#/' + p.toLowerCase()} key={p} aria-current={p === page ? 'page' : undefined}>{p}</a>)}
      </nav>
      <div className={styles.tools}>
        <button className="icon" aria-label="Search" onClick={() => show('search')}><Icon name="search" size={25}/></button>
        <button className="icon" aria-label="Menu" onClick={() => show('menu')}><Icon name="menu" size={24}/></button>
      </div>
    </header>
    {page === 'Wardrobe' && <Wardrobe key={source} {...controls} pieces={pieces} selection={selection} onChange={setSelection} edit={edit} choose={choose}/>}
    {page === 'Today' && <Today key={source} {...controls} look={look} weather={weather} saved={saved}
      pending={saving || personal.loading || !!personal.error}
      onWear={() => {
        if(look) setWear(snapshot(localDay(),look,weather.settings.mode==='Manual'||weather.current?weather.settings:null))
      }}
      toggleSaved={() => {
        if (!look) return
        const ref=ids(look)
        void star({key:favoriteKey(source,ref),source,ref,date:localDay()},saved)
      }}/>}
    {page === 'Journal' && <Journal items={personal.items} source={source} change={switchTo} entries={personal.journal}
      favorites={stars} choose={choose} remove={f=>void star(f,true)} log={personal.log} busy={saving}
      error={personal.error} retry={personal.retry} loading={personal.loading}/>}
    {wear && <RecordEditor wear entry={wear} previous={personal.journal.find(e=>e.date===wear.date)} pieces={pieces}
      close={()=>setWear(undefined)} save={async (previous,next)=>{ await personal.log(previous,next); setMessage('Saved to Journal.') }}/>}
    {message && <button className={styles.toast} role="status" onClick={()=>setMessage('')}>{message}</button>}
    {panel === 'login' ? <Login close={close} hasData={!!(personal.items.length||personal.journal.length||personal.favorites.length||personal.error||personal.loading)}/> : panel === 'storage' ? <DataStorage close={close} backup={()=>show('backup')}/> : panel === 'backup' ? <Backup close={close}/> : panel === 'add' || panel === 'edit' ? <Editor current={editing} close={close}
      category={selection.category === 'All' ? 'Tops' : selection.category}
      save={async (details, photos) => {
        const item = await personal.save(details, editing, photos)
        if (editing && (item.status === 'Laundry' || item.category !== editing.category)) forget(item.id)
        switchTo('personal')
        focus(item)
      }}
      remove={async () => {
        if (!editing) return
        await personal.remove(editing)
        forget(editing.id)
        setSelection({ category: 'All' })
        close()
      }}/> : panel && <Panel key={panel} name={panel} pieces={pieces} source={source} show={show}
        close={close} unavailable={stars.length-favorites.length} favorites={favorites} choose={i => choose(favorites[i])} select={focus}/>}
  </>
}
