import { useEffect, useState } from 'react'
import { examples, pieces, type Look } from './data/wardrobe'
import { Icon } from './components/Icon'
import { Panel, type PanelName } from './components/Panel'
import { Wardrobe, type Selection } from './pages/Wardrobe'
import { Today } from './pages/Today'
import styles from './App.module.css'

const pages = ['Today', 'Wardrobe', 'Journal'] as const
const route = () => pages.find(page => '#/' + page.toLowerCase() === location.hash) ?? 'Wardrobe'
const matches = (a: Look, b: Look) => a.top === b.top && a.bottom === b.bottom

export function App() {
  const [page, setPage] = useState(route)
  const [panel, show] = useState<PanelName>()
  const [selection, setSelection] = useState<Selection>({ category: 'All', piece: pieces[0] })
  const [look, setLook] = useState(examples[2])
  const [favorites, setFavorites] = useState<Look[]>([])
  const saved = favorites.some(item => matches(item, look))
  function choose(next: Look) {
    setLook(next)
    show(undefined)
    location.hash = '/today'
  }
  useEffect(() => {
    const navigate = () => { setPage(route()); show(undefined) }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => { document.title = 'DWear · ' + page }, [page])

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
    {page === 'Wardrobe' && <Wardrobe selection={selection} onChange={setSelection} onAdd={() => show('add')} choose={choose}/>}
    {page === 'Today' && <Today look={look} choose={setLook} saved={saved}
      toggleSaved={() => setFavorites(saved ? favorites.filter(item => !matches(item, look)) : [look, ...favorites])}/>}
    {page === 'Journal' && <main className={styles.journal}>
      <h1><em>My</em> Journal</h1>
      <p>Outfit history is coming soon.</p>
      <a href="#/today">Try today’s look <Icon name="right" size={16}/></a>
    </main>}
    {panel && <Panel key={panel} name={panel} show={show} close={() => show(undefined)} favorites={favorites}
      choose={i => choose(favorites[i])} select={piece => {
        setSelection({ piece, category: 'All' })
        show(undefined)
        location.hash = '/wardrobe'
      }}/>}
  </>
}
