import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../components/Icon'
import { cities, condition, day, forecast, locate, type Place, type Range } from './service'
import type { Settings, Weather } from './useWeather'
import panel from '../components/Panel.module.css'
import css from './WeatherPanel.module.css'

const degrees = (n: number) => Math.round(n) + '°'
const percent = (value: number) => (value + 10) / 55 * 100 + '%'
function Thermometer({ value, change }: { value: Range; change: (v: Range) => void }) {
  const handle = useRef<keyof Range | null>(null)
  const start = useRef(0)
  const { low, high } = value
  function set(which: keyof Range, n: number) {
    change(which === 'low' ? { low: Math.min(n,high), high } : { low, high: Math.max(n,low) })
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    const track = e.currentTarget.getBoundingClientRect()
    const n = Math.max(-10, Math.min(45, Math.round((e.clientX-track.left-12)/(track.width-24)*55)-10))
    if (e.type === 'pointerdown') {
      if (!e.isPrimary || e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      start.current = n
      handle.current = n < (low+high)/2 ? 'low' : 'high'
    } else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    if (low === high && start.current === low) handle.current = n < low ? 'low' : 'high'
    if (handle.current) set(handle.current,n)
  }
  return <div className={css.thermo}>
    <div className={css.line}><span>Low <b>{degrees(low)}</b></span><span>High <b>{degrees(high)}</b></span></div>
    <div className={css.slider} onPointerDown={drag} onPointerMove={drag}>
      <div className={css.track}><div style={{left:percent(low), right:'calc(100% - ' + percent(high) + ')'}}/></div>
      {(['low','high'] as const).map(which => <input key={which} type="range" min="-10" max="45" step="1"
        aria-label={which === 'low' ? 'Minimum temperature' : 'Maximum temperature'}
        aria-valuemin={which === 'low' ? -10 : low} aria-valuemax={which === 'low' ? high : 45}
        aria-valuetext={value[which] + ' degrees Celsius'} value={value[which]} onChange={e => set(which,Number(e.target.value))}/>)}
    </div>
    <div className={css.line}><small>−10°C</small><small>45°C</small></div>
  </div>
}

export function WeatherEntry({ weather }: { weather: Weather }) {
  const [open,setOpen] = useState(false)
  const { current, range, settings, error } = weather
  return <>
    <button className={css.entry} aria-label="Weather styling" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Icon name={current ? condition(current.code)[1] : settings.mode === 'Manual' ? 'temp' : 'cloud'} size={16}/>
      {range ? degrees(range.low) + ' – ' + degrees(range.high) + 'C' : error ? 'Retry weather' : 'Weather — °C'}
      {settings.enabled && range && <i/>}<Icon name="down" size={13}/>
    </button>
    {open && createPortal(<WeatherPanel weather={weather} close={() => setOpen(false)}/>,document.body)}
  </>
}
function WeatherPanel({ weather, close }: { weather: Weather; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const request = useRef<AbortController | null>(null)
  const [draft,setDraft] = useState(weather.settings)
  const [query,setQuery] = useState('')
  const [places,setPlaces] = useState<Place[]>([])
  const [busy,setBusy] = useState('')
  const [error,setError] = useState(weather.error)
  const [blocked,setBlocked] = useState(false)
  const update = (patch: Partial<Settings>) => setDraft(d => ({...d,...patch}))
  const auto = draft.mode === 'Auto'
  const data = draft.auto
  const valid = data && data.date === day(data.zone)
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => { request.current?.abort(); node.close() }
  }, [])
  async function run(kind: 'Search' | 'Locate' | 'Load', place?: Place) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const {signal} = controller
    setBusy(kind)
    setError('')
    setPlaces([])
    setBlocked(true)
    try {
      if (kind === 'Search') {
        const results = await cities(query,signal)
        if (!signal.aborted) setPlaces(results)
      } else {
        const target = place ?? await locate()
        if (signal.aborted) return
        const next = await forecast(target,signal)
        if (!signal.aborted) {
          update({auto:next})
          setBlocked(false)
          setQuery('')
        }
      }
    } catch (err) {
      if (!signal.aborted) setError(err instanceof Error ? err.message : 'Try Manual.')
    } finally { if (!signal.aborted) setBusy('') }
  }
  function switchMode(mode: Settings['mode']) {
    request.current?.abort()
    setBusy(''); setError(''); setPlaces([]); setBlocked(false); setQuery('')
    update({mode})
  }
  const disabled = auto && (blocked || !!query || (draft.enabled && !valid))
  return <dialog className={panel.dialog + ' ' + css.dialog} ref={dialog} aria-labelledby="weather-title"
    onCancel={close} onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className={css.body}>
      <div className={panel.head}><h2 id="weather-title">Weather styling</h2>
        <button className="icon" aria-label="Close" onClick={close}><Icon name="close"/></button>
      </div>
      <div className={css.segment}>{(['Auto','Manual'] as const).map(m =>
        <button key={m} aria-pressed={draft.mode === m} onClick={() => switchMode(m)}>{m}</button>)}</div>
      {auto ? <section>
        <form className={css.search} onSubmit={e => { e.preventDefault(); void run('Search') }}>
          <input type="search" placeholder="Search city" aria-label="City" required minLength={2} value={query}
            onChange={e => {setQuery(e.target.value); setPlaces([]); setBlocked(false); setError('')}} disabled={!!busy}/>
          <button className="icon" disabled={!!busy || query.trim().length<2} aria-label="Search city"><Icon name="search" size={19}/></button>
        </form>
        {places.map((p,i) => <button className={css.result} key={i} onClick={() => run('Load',p)}>{p.label}</button>)}
        <div className={css.line}>
          <button disabled={!!busy} onClick={() => run('Locate')}><Icon name="locate" size={17}/>Use my location</button>
          {data && <button disabled={!!busy} onClick={() => run('Load', data.place)}>Refresh</button>}
        </div>
        {busy && <p role="status">{busy === 'Locate' ? 'Finding location…' : 'Loading…'}</p>}
        {error && <p role="alert">{error}</p>}
        {data && valid && !blocked && !query ? <>
          <div className={css.forecast}><Icon name={condition(data.code)[1]} size={32}/>
            <div><strong>{data.place.label}</strong><small>{condition(data.code)[0]}</small></div>
            <b>{degrees(data.low)} – {degrees(data.high)}C</b>
          </div>
          <small>{data.date} · Updated {new Date(data.updated).toLocaleTimeString('en-GB',{timeZone:data.zone,hour:'2-digit',minute:'2-digit'})} · {data.zone}</small>
        </> : !busy && !error && !places.length && <small>{data && !valid ? 'Forecast expired. Refresh or use Manual.' : 'Choose a city or use your location for today’s forecast.'}</small>}
        <small className={css.credit}>Weather by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> · Cities by GeoNames. Searches and coordinates are sent to Open-Meteo.</small>
      </section> : <section>
        <Thermometer value={draft.manual} change={manual => update({manual})}/>
        <small>Manual temperatures · No location needed</small>
      </section>}
      <h3>Personal comfort</h3>
      <div className={css.segment}>{([-3,0,3] as const).map((offset,i) =>
        <button key={offset} aria-pressed={draft.offset === offset} onClick={() => update({offset})}>{['Runs cold','Normal','Runs hot'][i]}</button>)}</div>
      <small>{draft.offset ? (draft.offset > 0 ? '+' : '') + draft.offset + '°C for styling only. Display stays unchanged.' : 'Use the displayed temperatures for styling.'}</small>
      <label className={css.toggle}>Style outfits for the weather
        <input type="checkbox" checked={draft.enabled} onChange={e => update({enabled:e.target.checked})}/>
      </label>
      <div className={css.footer}><button onClick={close}>Cancel</button>
        <button disabled={disabled || !!busy} onClick={() => {
          weather.save({...draft,auto: auto && !blocked && !query ? data : undefined})
          close()
        }}>Apply</button></div>
    </div>
  </dialog>
}
