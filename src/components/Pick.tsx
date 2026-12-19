import { useState } from 'react'
import { examples, shuffle, type Look } from '../data/wardrobe'
import { Outfit } from './Outfit'
import { RandomButton } from './Icon'
import styles from './Pick.module.css'

export function Pick({ index, choose }: { index: 0 | 1; choose: (look: Look) => void }) {
  const [look, setLook] = useState(examples[index])
  return <aside className={styles.pick} data-side={index}>
    <h2 className="eyebrow">Daily pick 0{index + 1}</h2>
    <button className={styles.view} onClick={() => choose(look)} aria-label={'Try daily pick ' + (index + 1)}>
      <Outfit look={look}/>
    </button>
    <RandomButton label={'Random daily pick ' + (index + 1)} onClick={() => setLook(shuffle(look))}/>
  </aside>
}
