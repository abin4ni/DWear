import { useState } from 'react'
import { Source, type CollectionProps } from '../components/Source'
import { canShuffle, changePiece, shuffle, slots, type Look, type Slot } from '../data/wardrobe'
import { Pick } from '../components/Pick'
import { Outfit } from '../components/Outfit'
import { Icon, RandomButton } from '../components/Icon'
import styles from './Today.module.css'

export function Today({ look, choose, saved, toggleSaved, source, change, pool, loading, error, retry, onAdd }: CollectionProps & {
  look?: Look; choose: (look: Look) => void; saved: boolean; toggleSaved: () => void
}) {
  const [locked, setLocked] = useState<Slot[]>([])
  const tryPick = (pick: Look) => {
    setLocked([])
    choose(pick)
  }
  return <main className="showroom">
    <div className="heading">
      <h1><em>Today’s</em> Look</h1>
      <p className="eyebrow"><Source source={source} change={change}/> <span>·</span> <Icon name="cloud" size={16}/> Weather — °C</p>
    </div>
    {!look ? <div className="empty" role="status">
      {loading ? 'Opening your wardrobe…' : error ? <>{error}<button onClick={retry}>Retry</button></> :
        <><h2>Ready for a look?</h2>
          <p>Choose at least one available top or jacket and one bottom. Laundry is excluded.</p>
          <button onClick={onAdd}>Add clothing</button></>}
    </div> : <>
    <Pick index={0} choose={tryPick} pool={pool}/>
    <div className={styles.styling}>
      <div className={styles.outfit} aria-live="polite"><Outfit look={look}/></div>
      {slots.map(slot => {
        const pinned = locked.includes(slot)
        return <div key={slot} className={styles.row} data-slot={slot}>
          <button className="circle" aria-label={'Previous ' + slot} disabled={pinned || pool[slot].length < 2} onClick={() => choose(changePiece(pool, look, slot, -1))}><Icon name="left"/></button>
          <div className={styles.right}>
            <button className="circle" aria-label={'Next ' + slot} disabled={pinned || pool[slot].length < 2} onClick={() => choose(changePiece(pool, look, slot, 1))}><Icon name="right"/></button>
            <button className="icon" aria-label={'Lock ' + slot} aria-pressed={pinned} onClick={() => setLocked(pinned ? locked.filter(s => s !== slot) : [...locked, slot])}>
              <Icon name={pinned ? 'lock' : 'unlock'} size={18}/>
            </button>
          </div>
        </div>
      })}
    </div>
    <Pick index={1} choose={tryPick} pool={pool}/>
    <div className={styles.actions}>
      {!canShuffle(pool, locked) && <span className={styles.notice}>{canShuffle(pool) ? 'Unlock a piece to change the look.' : 'Add more available pieces for a new look.'}</span>}
      <RandomButton label="Random outfit" disabled={!canShuffle(pool, locked)} onClick={() => choose(shuffle(pool, look, locked))}/>
      <button className="circle" aria-pressed={saved} aria-label="Favorite outfit" title="Favorites last until reload" onClick={toggleSaved}>
        <Icon name="heart" filled={saved}/>
      </button>
    </div>
    </>}
  </main>
}
