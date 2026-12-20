// Optional network check. Fixed public city coordinates, no device location.
import { chromium } from 'playwright-core'
import { preview } from 'vite'
const server = await preview({preview:{host:'127.0.0.1',port:4189}})
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'})
try {
  const page = await browser.newPage()
  await page.goto(server.resolvedUrls.local[0])
  for (const url of ['https://geocoding-api.open-meteo.com/v1/search?name=Taipei&count=5&language=en&format=json',
    'https://api.open-meteo.com/v1/forecast?latitude=25.04&longitude=121.56&timezone=auto&daily=temperature_2m_min%2Ctemperature_2m_max%2Cweather_code&forecast_days=1']) {
    console.log('GET',url)
    page.once('requestfailed',r=>console.log(r.failure()))
    try {
      const result=await page.evaluate(async url=>{
        const response = await fetch(url,{signal:AbortSignal.timeout(9000),credentials:'omit',referrerPolicy:'no-referrer'})
        if(!response.ok) throw Error('HTTP '+response.status)
        const data = await response.json()
        if (data.results?.[0]?.name) return data.results[0].name
        if (!data.timezone || !data.daily?.time[0] || !['temperature_2m_min','temperature_2m_max','weather_code'].every(k=>Number.isFinite(data.daily[k][0]))) throw Error('Unexpected response')
        return [data.timezone,data.daily]
      },url)
      console.log('PASS',result)
    } catch(e) {console.log('FAILED',e.message);process.exitCode=1}
  }
} finally { await browser.close(); await server.close() }
