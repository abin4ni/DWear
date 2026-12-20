import type { Styling } from '../data/useStyling'
import type { Look } from '../data/wardrobe'
import { Outfit } from './Outfit'
import { RandomButton } from './Icon'
import styles from './Pick.module.css'

export function Pick({ index, choose, styling }: { index: 0 | 1; choose: (look: Look) => void; styling: Styling }) {
  const look = styling.picks[index]
  if (!look) return null
  return <aside className={styles.pick} data-side={index}>
    <h2 className="eyebrow">Daily pick 0{index + 1}</h2>
    <button className={styles.view} onClick={() => choose(look)} aria-label={'Try daily pick ' + (index + 1)}>
      <Outfit look={look}/>
      {look.outerwear && <span className={styles.coat}>+ {look.outerwear.name}</span>}
    </button>
    <RandomButton label={'Random daily pick ' + (index + 1)} disabled={!styling.canRandomPick} onClick={() => styling.randomPick(index)}/>
  </aside>
}
