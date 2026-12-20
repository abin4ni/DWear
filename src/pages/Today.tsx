import { WeatherEntry } from '../weather/WeatherPanel'
import type { Weather } from '../weather/useWeather'
import { advice } from '../data/styling'
import { Source, type CollectionProps } from '../components/Source'
import { slots, type Look } from '../data/wardrobe'
import { Pick } from '../components/Pick'
import { Outfit } from '../components/Outfit'
import { Icon, RandomButton } from '../components/Icon'
import styles from './Today.module.css'

export function Today({ look, styling, weather, saved, toggleSaved, source, change, pool, loading, error, retry, onAdd, pending, onWear }: CollectionProps & {
  pending: boolean; onWear: ()=>void
  look?: Look; weather: Weather; saved: boolean; toggleSaved: () => void
}) {
  const { locks: locked, toggle, canRandom } = styling
  const tip = look && weather.climate ? advice(look,weather.climate,locked) : ''
  const note = weather.unsaved ? 'Settings only available for this session.' :
    weather.error ? (weather.current ? 'Using cached forecast · Refresh failed' : 'Weather unavailable · Using regular Random') : tip
  return <main className="showroom">
    <div className="heading">
      <h1><em>Today’s</em> Look</h1>
      <div className="eyebrow"><Source source={source} change={change}/> <span>·</span> <WeatherEntry weather={weather}/></div>
    </div>
    {!look ? <div className="empty" role="status">
      {loading ? 'Opening your wardrobe…' : error ? <>{error}<button onClick={retry}>Retry</button></> :
        <><h2>Ready for a look?</h2>
          <p>Choose at least one available top or jacket and one bottom. Laundry is excluded.</p>
          <button onClick={onAdd}>Add clothing</button></>}
    </div> : <>
    <Pick index={0} choose={styling.choose} styling={styling}/>
    <div className={styles.styling}>
      <div className={styles.outfit} aria-live="polite"><Outfit look={look}/></div>
      {slots.map(slot => {
        const pinned = locked.includes(slot)
        return <div key={slot} className={styles.row} data-slot={slot}>
          <button className="circle" aria-label={'Previous ' + slot} disabled={pinned || pool[slot].length < 2} onClick={() => styling.step(slot, -1)}><Icon name="left"/></button>
          <div className={styles.right}>
            <button className="circle" aria-label={'Next ' + slot} disabled={pinned || pool[slot].length < 2} onClick={() => styling.step(slot, 1)}><Icon name="right"/></button>
            <button className="icon" aria-label={'Lock ' + slot} aria-pressed={pinned} onClick={() => toggle(slot)}>
              <Icon name={pinned ? 'lock' : 'unlock'} size={18}/>
            </button>
          </div>
        </div>
      })}
    </div>
    <Pick index={1} choose={styling.choose} styling={styling}/>
    <div className={styles.actions}>
      {(!canRandom || note) && <span className={styles.notice} role="status" title={note}>
        {!canRandom ? (locked.length ? (tip.startsWith('Locked') ? 'Locked piece may not suit the weather · Unlock to shuffle' : 'Unlock a piece to change the look.') :
          look.outerwear ? '+ ' + look.outerwear.name + ' · Only one look available' : 'Add more available pieces for a new look.') : note}
      </span>}
      <RandomButton label="Random outfit" disabled={!canRandom} onClick={styling.random}/>
      <button className="circle" disabled={pending} aria-pressed={saved} aria-label="Favorite outfit" title={saved?'Remove favorite':'Save favorite'} onClick={toggleSaved}>
        <Icon name="heart" filled={saved}/>
      </button>
      <button className={styles.wear} disabled={pending} onClick={onWear}>Wear today</button>
    </div>
    </>}
  </main>
}
