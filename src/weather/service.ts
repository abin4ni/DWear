export type Place = { label: string; latitude: number; longitude: number }
export type Range = { low: number; high: number }
export type Forecast = Range & {
  place: Place; code: number; zone: string; date: string; updated: number
}
export const ttl = 60 * 60 * 1000
const timeout = 9000
export function day(zone?: string, now = Date.now()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}
export function validPlace(p?: Place): p is Place {
  return !!p && typeof p.label === 'string' && Number.isFinite(p.latitude) && Math.abs(p.latitude) <= 90 &&
    Number.isFinite(p.longitude) && Math.abs(p.longitude) <= 180
}
export function condition(code: number) {
  if (code === 0) return ['Clear', 'sun'] as const
  if (code <= 3) return ['Cloudy', 'cloud'] as const
  if (code <= 48) return ['Fog', 'fog'] as const
  if (code >= 95) return ['Thunderstorm', 'storm'] as const
  if ((code >= 71 && code <= 77) || code >= 85) return ['Snow', 'snow'] as const
  return ['Rain', 'rain'] as const
}
export function validForecast(f?: Forecast): f is Forecast {
  try {
    return !!f && validPlace(f.place) && typeof f.zone === 'string' && !!f.zone &&
      Number.isFinite(f.updated) && f.updated <= Date.now() && f.date === day(f.zone, f.updated) &&
      Number.isFinite(f.low) && Number.isFinite(f.high) && f.low >= -100 && f.high <= 70 && f.low <= f.high &&
      [0,1,2,3,45,48,51,53,55,56,57,61,63,65,66,67,71,73,75,77,80,81,82,85,86,95,96,99].includes(f.code)
  } catch { return false }
}
async function request(url: URL, signal: AbortSignal) {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  signal.addEventListener('abort', cancel)
  const timer = setTimeout(cancel, timeout)
  try {
    const response = await fetch(url, { signal: controller.signal, referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'no-store' })
    if (!response.ok) throw new Error()
    return await response.json()
  } catch {
    throw new Error(controller.signal.aborted ? 'Request timed out. Retry or use Manual.' : 'Weather unavailable. Check your connection or use Manual.')
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}
export async function cities(query: string, signal: AbortSignal): Promise<Place[]> {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
  url.search = new URLSearchParams({ name: query.trim(), count: '5', language: 'en', format: 'json' }).toString()
  const data = await request(url, signal)
  const places: Place[] = []
  if (Array.isArray(data?.results)) {
    for (const row of data.results) {
      if (typeof row?.name !== 'string') continue
      const p = { label: [...new Set([row.name, row.admin1, row.country].filter(Boolean))].join(', '),
        latitude: row.latitude, longitude: row.longitude }
      if (validPlace(p)) places.push(p)
    }
  }
  if (!places.length) throw new Error('No cities found. Try another spelling.')
  return places
}
export function locate(): Promise<Place> {
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('Location unavailable. Search for a city or use Manual.'))
    if (!navigator.geolocation) return fail()
    const round = (n: number) => Math.round(n * 100) / 100
    navigator.geolocation.getCurrentPosition(({ coords }) => resolve({
      label: 'Device location', latitude: round(coords.latitude), longitude: round(coords.longitude),
    }), fail, { timeout, maximumAge: 300000 })
  })
}
export async function forecast(place: Place, signal: AbortSignal): Promise<Forecast> {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.search = new URLSearchParams({
    latitude: String(place.latitude), longitude: String(place.longitude), timezone: 'auto',
    daily: 'temperature_2m_min,temperature_2m_max,weather_code', forecast_days: '1',
  }).toString()
  const data = await request(url, signal)
  const daily = data?.daily
  if (!['time','temperature_2m_min','temperature_2m_max','weather_code'].every(k => Array.isArray(daily?.[k]))) {
    throw new Error('Invalid or outdated forecast. Retry or use Manual.')
  }
  const f = { place, zone: data?.timezone, date: daily?.time?.[0], updated: Date.now(),
    low: daily?.temperature_2m_min?.[0], high: daily?.temperature_2m_max?.[0], code: daily?.weather_code?.[0] }
  if (!validForecast(f)) throw new Error('Invalid or outdated forecast. Retry or use Manual.')
  return f
}
