import { useEffect, useState } from 'react'
import { demoPieces, ids, initialLook, makePool, resolveLook, same, type Look, type LookIds, type Piece } from './data/wardrobe'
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
  try { return localStorage.getItem(preference) === 'personal' ? 'personal' : 'demo' }
  catch { return 'demo' }
}

export function App() {
  const personal = useWardrobe()
  const [page, setPage] = useState(route)
  const [panel, show] = useState<PanelName | 'add' | 'edit'>()
  const [source, setSource] = useState(lastSource)
  const [selection, setSelection] = useState<Selection>({ category: 'All' })
  const [active, setActive] = useState<LookIds>()
  const [stars, setStars] = useState<LookIds[]>([])
  const pieces = source === 'demo' ? demoPieces : personal.items
  const pool = makePool(pieces)
  const look = resolveLook(pool, active) ?? initialLook(pool, 2)
  const favorites = stars.map(ref => resolveLook(pool, ref)).filter((l): l is Look => !!l)
  const saved = look ? stars.some(star => same(star, ids(look))) : false
  const editing = panel === 'edit' ? personal.items.find(p => p.id === selection.id) : undefined
  const close = () => show(undefined)
  function switchTo(next: Collection) {
    if (next === source) return
    setSource(next)
    setSelection({ category: 'All' })
    setActive(undefined)
    try { localStorage.setItem(preference, next) } catch { /* Browsing still works without preferences. */ }
  }
  function choose(next: Look) {
    setActive(ids(next))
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
    const uses = (ref: LookIds) => ref.top === id || ref.bottom === id || ref.shoes === id
    setStars(list => list.filter(ref => !uses(ref)))
    if (active && uses(active)) setActive(undefined)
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
    source, change: switchTo, pool, onAdd: () => show('add'),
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
    {page === 'Today' && <Today key={source} {...controls} look={look} choose={next => setActive(ids(next))} saved={saved}
      toggleSaved={() => {
        if (look) setStars(saved ? stars.filter(item => !same(item, ids(look))) : [ids(look), ...stars])
      }}/>}
    {page === 'Journal' && <main className={styles.journal}>
      <h1><em>My</em> Journal</h1>
      <p>Outfit history is coming soon.</p>
      <a href="#/today">Try today’s look <Icon name="right" size={16}/></a>
    </main>}
    {panel === 'add' || panel === 'edit' ? <Editor current={editing} close={close}
      category={selection.category === 'All' ? 'Tops' : selection.category}
      save={async (details, photos) => {
        const item = await personal.save(details, editing, photos)
        if (editing && (item.status === 'Laundry' || item.category !== editing.category)) forget(item.id)
        if (item.category === 'Shoes' && item.status === 'Available' && !pool.shoes.length) {
          setActive(look => look && { ...look, shoes: item.id })
        }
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
        close={close} favorites={favorites} choose={i => choose(favorites[i])} select={focus}/>}
  </>
}
