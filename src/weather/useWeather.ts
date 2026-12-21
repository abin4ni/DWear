import { cloudAvailable, scoped, queueEnabled } from '../auth/session'
import { refresh } from '../sync/queue'
import { savePreference } from '../sync/db'
import { preferenceFailed } from '../sync/controller'
import { useEffect, useState } from 'react'
import { day, forecast, ttl, validForecast, type Forecast, type Range } from './service'

export type Settings = {
  mode: 'Auto' | 'Manual'
  manual: Range
  offset: -3 | 0 | 3
  enabled: boolean
  auto?: Forecast
}
const key = 'dwear.weather.v1'
export function validSettings(s: Settings) {
  return !!s && ['Manual','Auto'].includes(s.mode) && [-3,0,3].includes(s.offset) && typeof s.enabled === 'boolean' &&
    Number.isInteger(s.manual?.low) && Number.isInteger(s.manual.high) && s.manual.low >= -10 &&
    s.manual.high <= 45 && s.manual.low <= s.manual.high && (s.auto === undefined || validForecast(s.auto))
}
function load(): Settings {
  try {
    const s: Settings = JSON.parse(localStorage.getItem(scoped(key)) || 'null')
    if (validSettings(s)) return s
  } catch { /* Use unconfigured weather when local storage is unavailable. */ }
  return { mode: 'Auto', manual: { low: 18, high: 26 }, offset: 0, enabled: false }
}

export function useWeather() {
  const [settings, apply] = useState(load)
  const [now, tick] = useState(Date.now)
  const [error, setError] = useState('')
  const [unsaved, setUnsaved] = useState(false)
  const auto = settings.mode === 'Auto' ? settings.auto : undefined
  const date = day(auto?.zone, now)
  const current = auto?.date === date ? auto : undefined
  const range = settings.mode === 'Manual' ? settings.manual : current
  const climate = settings.enabled && range ? { low: range.low + settings.offset, high: range.high + settings.offset } : undefined
  useEffect(() => {
    const update = () => tick(Date.now())
    const timer = setInterval(update, 30000)
    document.addEventListener('visibilitychange', update)
    window.addEventListener('pageshow', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('pageshow', update)
    }
  }, [])
  useEffect(() => {
    if(queueEnabled()){
      const update=()=>apply(load())
      window.addEventListener(refresh,update)
      return ()=>window.removeEventListener(refresh,update)
    }
    // A new device must not look like a pending migration just because it rendered defaults.
    try {
      if(cloudAvailable() && !settings.auto && settings.mode==='Auto' && !settings.enabled &&
       settings.manual.low===18 && settings.manual.high===26 && settings.offset===0 &&
       localStorage.getItem(scoped(key))===null)return
      localStorage.setItem(scoped(key), JSON.stringify(settings)); setUnsaved(false)
    }
    catch { setUnsaved(true) }
  }, [settings])
  useEffect(() => {
    if (!auto) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    function refresh() {
      if (!auto || controller.signal.aborted) return
      forecast(auto.place, controller.signal).then(next => {
        if (controller.signal.aborted) return
        setError('')
        tick(Date.now())
        apply(s => s.auto === auto ? { ...s, auto: next } : s)
      }).catch(err => {
        if (controller.signal.aborted) return
        setError(err.message)
        timer = setTimeout(refresh, 10 * 60000)
      })
    }
    timer = setTimeout(refresh, auto.date !== date ? 0 : Math.max(0, auto.updated + ttl - Date.now()))
    return () => { clearTimeout(timer); controller.abort() }
  }, [auto, date])
  return { settings, current, range, climate, date, error, unsaved,
    save: (next: Settings) => {
      setError(''); tick(Date.now()); apply(next)
      if(queueEnabled())void savePreference(key,JSON.stringify(next)).then(()=>setUnsaved(false))
        .catch(()=>{setUnsaved(true);preferenceFailed()})
    } }
}
export type Weather = ReturnType<typeof useWeather>
