import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { hashFor, pages, type Page } from '../routes'
import { Icon } from './Icon'
import { pillMotion } from './pillMotion'
import styles from '../App.module.css'
import mobile from './FloatingNav.module.css'

const icons = { Today: 'sun', Wardrobe: 'hanger', Collection: 'heart', Journal: 'calendar' } as const

function FloatingNav({ page }: { page: Page }) {
  const nav = useRef<HTMLElement>(null)
  useLayoutEffect(() => pillMotion(nav.current!), [])
  return <nav ref={nav} aria-label="Main" className={mobile.dock}>
    {pages.map(p => <button key={p} aria-current={p === page ? 'page' : undefined}
      onClick={() => { if (p !== page) location.hash = hashFor(p) }}>
      <Icon name={icons[p]} size={21}/><span>{p}</span>
    </button>)}
  </nav>
}

type Props = {
  page: Page
  open: (name: 'menu' | 'search' | 'add') => void
  children: ReactNode
}
export function AppShell({ page, open, children }: Props) {
  return <>
    <header className={styles.header}>
      <a className={styles.brand} href={hashFor('Today')} aria-label="DWear home">
        <img src={import.meta.env.BASE_URL + 'brand/dwear.png'} alt="DWear" width="940" height="256"/>
      </a>
      <nav aria-label="Main">
        {pages.map(p => <a href={hashFor(p)} key={p} aria-current={p === page ? 'page' : undefined}>{p}</a>)}
      </nav>
      <div className={styles.tools}>
        <button className="icon" aria-label="Search" onClick={() => open('search')}><Icon name="search"/></button>
        <button className="icon" aria-label="Add clothing" onClick={() => open('add')}><Icon name="add"/></button>
        <button className="icon" aria-label="Menu" title="Account and settings" onClick={() => open('menu')}><Icon name="menu"/></button>
      </div>
    </header>
    <div key={page} className={styles.content} data-scroll-root="" data-page={page}>{children}</div>
    <FloatingNav page={page}/>
  </>
}
