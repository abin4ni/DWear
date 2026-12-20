import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Photo } from './Photo'
import { wrap, type Piece } from '../data/wardrobe'
import { Icon } from './Icon'
import styles from './Rack.module.css'

function Rail() {
  return <svg className={styles.rail} viewBox="0 0 900 120" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="chrome">
        <stop stopColor="#484237"/><stop offset=".12" stopColor="#c3b9ad"/>
        <stop offset=".4" stopColor="#827769"/><stop offset=".52" stopColor="#5b5349"/>
        <stop offset=".85" stopColor="#b3a99a"/><stop offset="1" stopColor="#585145"/>
      </linearGradient>
    </defs>
    <path d="M5 115V69 Q5 49 26 47 L450 6 874 47 Q895 49 895 69 V115" stroke="url(#chrome)" strokeWidth="6" fill="none"/>
    <path d="M6 115V67 Q6 48 26 46 L450 5 874 46 Q894 48 894 67 V115" stroke="white" opacity=".76" strokeWidth="2" fill="none"/>
  </svg>
}

function Hanger() {
  return <svg className={styles.hanger} viewBox="0 0 110 58" preserveAspectRatio="none" aria-hidden="true">
    <path d="M44 16C44 -3 67 -2 67 14C67 23 55 26 55 34V50" fill="none" stroke="#6c6457" strokeWidth="2.3"/>
    <path d="M45 15C45 1 65 -1 66 14" fill="none" stroke="#fff" strokeWidth=".9"/>
    <path d="M0 58 43 41Q55 32 67 41L110 58" fill="#ab8c6d"/>
  </svg>
}

// Offsets follow the receding rail. Each item retains its identity during a change.
const positions = [0, 16, 26, 34, 39, 43]
function placement(offset: number, count: number) {
  const depth = Math.abs(offset)
  const side = Math.sign(offset)
  const distance = count === 2 ? depth * 30 : count === 4 ? depth * 20 : positions[depth] ?? 43
  const scale = [1, .86, .78, .69, .6, .53][depth]
  return {
    '--x': side * distance + '%',
    '--y': distance * .29 + '%',
    '--scale': scale,
    '--angle': side * [0, 49, 54, 58, 60, 62][depth] + 'deg',
    '--tilt': -side * (depth ? 6 : 0) + 'deg',
    '--blur': [0, 0, .4, 1.2, 2.1, 3.5][depth] + 'px',
    '--alpha': [1, 1, 1, .94, .83, .53][depth],
    zIndex: 6 - depth,
  } as CSSProperties
}

type RackProps = { items: Piece[]; selected: Piece; select: (item: Piece) => void; edit: (item: Piece) => void }
export function Rack({ items, selected, select, edit }: RackProps) {
  const index = items.indexOf(selected)
  const step = (delta: number) => select(items[wrap(index + delta, items.length)])
  const [drag, setDrag] = useState(0)
  const pointer = useRef<number | null>(null)
  const start = useRef<number | null>(null)
  const moved = useRef(false)

  function move(event: PointerEvent<HTMLDivElement>) {
    if (start.current === null || pointer.current !== event.pointerId) return
    const distance = event.clientX - start.current
    if (Math.abs(distance) > 7) moved.current = true
    setDrag(Math.max(-65, Math.min(distance * .43, 65)))
  }
  function finish(event: PointerEvent<HTMLDivElement>) {
    if (start.current === null || pointer.current !== event.pointerId) return
    const distance = event.clientX - start.current
    if (event.type === 'pointerup' && Math.abs(distance) > 35) step(distance < 0 ? 1 : -1)
    pointer.current = start.current = null
    setDrag(0)
  }

  return <section className={styles.rack} aria-label="Clothing carousel" aria-roledescription="carousel"
    onKeyDown={event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        step(event.key === 'ArrowLeft' ? -1 : 1)
      }
    }}>
    <Rail />
    <div className={styles.hangers} data-dragging={!!drag} style={{ transform: 'translateX(' + drag + 'px)' }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return
        pointer.current = event.pointerId
        start.current = event.clientX
        moved.current = false
        const target = event.target as Element
        target.setPointerCapture(event.pointerId)
      }} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}>
      {items.map((item, i) => {
        const middle = Math.floor(items.length / 2)
        const offset = wrap(i - index + middle, items.length) - middle
        if (Math.abs(offset) > 5) return null
        return <button key={item.id} className={styles.garment} data-depth={Math.abs(offset)} style={placement(offset, items.length)}
          aria-label={item.name} aria-pressed={!offset} tabIndex={offset === 0 ? 0 : -1}
          onClick={event => { if (!moved.current || event.detail === 0) offset ? select(item) : edit(item) }}>
          <Hanger/>
          <Photo piece={item} alt=""/>
        </button>
      })}
    </div>
    {items.length > 1 && <>
    <button className={'circle ' + styles.prev} aria-label="Previous piece" onClick={() => step(-1)}><Icon name="left"/></button>
    <button className={'circle ' + styles.next} aria-label="Next piece" onClick={() => step(1)}><Icon name="right"/></button>
    </>}
  </section>
}
