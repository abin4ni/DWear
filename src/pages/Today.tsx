import { useState } from 'react'
import { changePiece, shuffle, slots, type Look, type Slot } from '../data/wardrobe'
import { Pick } from '../components/Pick'
import { Outfit } from '../components/Outfit'
import { Icon, RandomButton } from '../components/Icon'
import styles from './Today.module.css'

export function Today({ look, choose, saved, toggleSaved }: {
  look: Look; choose: (look: Look) => void; saved: boolean; toggleSaved: () => void
}) {
  const [locked, setLocked] = useState<Slot[]>([])
  const tryPick = (pick: Look) => {
    setLocked([])
    choose(pick)
  }
  return <main className="showroom">
    <div className="heading">
      <h1><em>Today’s</em> Look</h1>
      <p className="eyebrow">Demo outfit <span>·</span> <Icon name="cloud" size={16}/> Weather — °C</p>
    </div>
    <Pick index={0} choose={tryPick}/>
    <div className={styles.styling}>
      <div className={styles.outfit} aria-live="polite"><Outfit look={look}/></div>
      {slots.map(slot => {
        const pinned = locked.includes(slot)
        return <div key={slot} className={styles.row} data-slot={slot}>
          <button className="circle" aria-label={'Previous ' + slot} disabled={pinned} onClick={() => choose(changePiece(look, slot, -1))}><Icon name="left"/></button>
          <div className={styles.right}>
            <button className="circle" aria-label={'Next ' + slot} disabled={pinned} onClick={() => choose(changePiece(look, slot, 1))}><Icon name="right"/></button>
            <button className="icon" aria-label={'Lock ' + slot} aria-pressed={pinned} onClick={() => setLocked(pinned ? locked.filter(s => s !== slot) : [...locked, slot])}>
              <Icon name={pinned ? 'lock' : 'unlock'} size={18}/>
            </button>
          </div>
        </div>
      })}
    </div>
    <Pick index={1} choose={tryPick}/>
    <div className={styles.actions}>
      <RandomButton label="Random outfit" disabled={locked.length === 2} onClick={() => choose(shuffle(look, locked))}/>
      <button className="circle" aria-pressed={saved} aria-label="Favorite outfit" title="Favorites last until reload" onClick={toggleSaved}>
        <Icon name="heart" filled={saved}/>
      </button>
    </div>
  </main>
}
