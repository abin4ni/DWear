import { useLayoutEffect, useRef, useState } from 'react'
import type { Piece } from '../data/wardrobe'
import { Photo } from './Photo'
import { Icon } from './Icon'
import { mountRack } from './rackMotion'
import styles from './Rack.module.css'

function Rail() {
  return <>
    <svg data-rail="" className={styles.rail} aria-hidden="true" fill="none">
      <defs>
        <linearGradient id="steel" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#7c776e"/><stop offset=".32" stopColor="#a9a49a"/><stop offset=".52" stopColor="#b9b4aa"/><stop offset=".78" stopColor="#948f85"/><stop offset="1" stopColor="#726d64"/>
        </linearGradient>
      </defs>
      <path stroke="rgb(56 52 44 / 14%)" strokeWidth="9" transform="translate(0 2)"/>
      <path stroke="url(#steel)" strokeWidth="8"/>
      <path stroke="var(--paper-white)" strokeWidth="1.4" opacity=".42" transform="translate(0 -2)"/>
    </svg>
    <i className={styles.socket}/><i className={styles.socket}/>
  </>
}

function Hanger({ clips }: { clips: boolean }) {
  return <svg data-hook="" viewBox="-60 0 120 34" className={styles.hanger} aria-hidden="true">
    <path d="M-6 8 Q-6 0 0 0 C9 0 8 10 3 13 Q0 15 0 18 V23" stroke="#5c5850" strokeWidth="1.9" fill="none"/>
    {clips ? <>
      <path d="M-55 22 H55" stroke="#756d63" strokeWidth="4"/>
      <path d="M-37 20 V31 M37 20 V31" stroke="#5b544c" strokeWidth="7"/>
    </> : <path d="M-59 33 Q-58 29 -52 28 L-7 19 Q0 17 7 19 L52 28 Q58 29 59 33 L0 24Z" fill="#9b8166"/>}
  </svg>
}

type Props = { items: Piece[]; index: number; select: (item: Piece) => void; focus: (item: Piece) => void }
export function Rack({ items, index, select, focus }: Props) {
  const root = useRef<HTMLElement>(null)
  const motion = useRef<ReturnType<typeof mountRack> | null>(null)
  const [{center, sides}, setWindow] = useState({center:index, sides:1})
  const latest = useRef(select)
  useLayoutEffect(() => { latest.current = select })
  useLayoutEffect(() => {
    const engine = mountRack(root.current!, items.length, index, i => latest.current(items[i]),
      (center, sides) => setWindow({center, sides}))
    motion.current = engine
    return () => { engine.destroy(); motion.current = null }
  }, [items, index])
  useLayoutEffect(() => { motion.current?.paint() }, [center, sides, items])
  const start = Math.max(0, center - sides - 1)
  return <section ref={root} className={styles.rack} aria-label="Clothing carousel" aria-roledescription="carousel"
    onKeyDown={e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        motion.current?.step(e.key === 'ArrowLeft' ? -1 : 1, true)
      }
    }}>
    <Rail/>
    <div data-track="" className={styles.track}>
      {items.slice(start, center + sides + 2).map((item, slot) => {
        const i = start + slot
        const shoe = item.category === 'Shoes'
        return <button key={item.id} data-index={i} className={styles.anchor}
          aria-label={item.name} aria-pressed={i === index} tabIndex={i === index ? 0 : -1}
          onClick={() => i === index ? focus(item) : motion.current?.snap(i)}>
          <span className={styles.layer} data-kind={item.category}>
            {!shoe && <Hanger clips={item.category === 'Bottoms'}/>}
            <Photo piece={item} alt=""/>
          </span>
        </button>
      })}
    </div>
    {items.length > 1 && <>
      <button className={'circle ' + styles.prev} aria-label="Previous piece" aria-disabled={!index}
        onClick={() => motion.current?.step(-1)}><Icon name="left"/></button>
      <button className={'circle ' + styles.next} aria-label="Next piece" aria-disabled={index === items.length - 1}
        onClick={() => motion.current?.step(1)}><Icon name="right"/></button>
    </>}
  </section>
}
