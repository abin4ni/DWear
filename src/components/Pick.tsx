import { useState } from 'react'
import { canShuffle, ids, initialLook, resolveLook, shuffle, type Look, type LookIds, type Pool } from '../data/wardrobe'
import { Outfit } from './Outfit'
import { RandomButton } from './Icon'
import styles from './Pick.module.css'

export function Pick({ index, choose, pool }: { index: 0 | 1; choose: (look: Look) => void; pool: Pool }) {
  const [chosen, setChosen] = useState<LookIds>()
  const look = resolveLook(pool, chosen && { ...chosen, shoes: chosen.shoes ?? pool.shoes[0]?.id }) ?? initialLook(pool, index)
  if (!look || !canShuffle(pool)) return null
  return <aside className={styles.pick} data-side={index}>
    <h2 className="eyebrow">Daily pick 0{index + 1}</h2>
    <button className={styles.view} onClick={() => choose(look)} aria-label={'Try daily pick ' + (index + 1)}>
      <Outfit look={look}/>
    </button>
    <RandomButton label={'Random daily pick ' + (index + 1)} onClick={() => setChosen(ids(shuffle(pool, look)))}/>
  </aside>
}
