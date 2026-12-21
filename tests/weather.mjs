import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer, preview } from 'vite'

const out = '../DWear.local/ProjectArchive/DWear/V0.5.0-C.3/.work/weather'
await mkdir(out,{recursive:true})
const results=[], errors=[]
function pass(name) { results.push(name); console.log('PASS',name) }
// This short-lived SSR loader needs no browser dependency scan.
const vite = await createServer({optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false,watch:null},appType:'custom'})
try {
  const { recommend, band, coatTarget, advice } = await vite.ssrLoadModule('/src/data/styling.ts')
  const { demoPieces, makePool, resolveLook, ids } = await vite.ssrLoadModule('/src/data/wardrobe.ts')
  const { day, validForecast } = await vite.ssrLoadModule('/src/weather/service.ts')
  const pool=makePool(demoPieces)
  const hot={low:28,high:33}, cold={low:4,high:9}, swing={low:22,high:32}
  assert.deepEqual([30,29,26,25,22,21,18,17,14,13,10,9].map(n=>band(n).min),[30,26,26,22,22,18,18,14,14,10,10,-Infinity])
  const summer=recommend(pool,hot), winter=recommend(pool,cold)
  assert.equal(summer.top.sleeve,'Short')
  assert.equal(summer.outerwear,undefined)
  assert.equal(winter.top.warmth,'Heavy')
  assert.equal(winter.outerwear.category,'Outerwear')
  assert.equal(coatTarget(swing),0)
  assert.equal(recommend(pool,swing).outerwear.warmth,'Light')
  assert.match(advice(recommend(pool,swing),swing,[]),/Layer/)
  assert.equal(recommend(pool,{low:18,high:23}).top.warmth,'Light')
  assert.equal(recommend(pool,{low:15,high:20}).top.warmth,'Medium')
  assert.equal(recommend(pool,{low:21,high:26}).top.sleeve,'Short')
  pass('Seven climate bands, comfort offsets, warm/cold and daily swing')
  const personal=demoPieces.map(p=>({...p,demo:false,status:['polo','harrington','denim'].includes(p.id)?'Laundry':'Available'}))
  const pool2=makePool(personal)
  for(const r of [hot,cold,swing]){
    const list=[]
    for(let i=0;i<3;i++){
      const look=recommend(pool2,r,undefined,[],list,true)
      assert.ok(Object.values(look).every(p=>!p||(!p.demo && p.status==='Available')))
      list.push(look)
    }
    assert.equal(new Set(list.map(l=>JSON.stringify(ids(l)))).size,3)
  }
  assert.equal(recommend(makePool([]),cold),undefined)
  const sparse=makePool([summer.top,summer.bottom])
  assert.equal(recommend(sparse,cold).outerwear,undefined)
  assert.deepEqual(ids(recommend(sparse,cold,recommend(sparse,cold),[],[],true)),ids(recommend(sparse,cold)))
  const legacy=resolveLook(pool,{top:'chore',bottom:'ivory'})
  assert.equal(legacy.top.id,'chore')
  assert.equal(recommend(pool,cold,summer,['top'],[],true).top.id,summer.top.id)
  assert.equal(resolveLook(pool2,ids(winter)),undefined)
  pass('No demo or laundry leakage, distinct picks, locked item, sparse wardrobe and legacy IDs')
  const time=Date.parse('2026-12-20T16:01:00Z')
  assert.equal(day('Asia/Taipei',time),'2026-12-21')
  assert.equal(day('America/New_York',time),'2026-12-20')
  assert.equal(validForecast({zone:'Invalid',date:'bad'}),false)
  pass('Local date boundaries by IANA time zone')
} finally {await vite.close()}

const server=await preview({mode:'guest-test',appType:'mpa',preview:{host:'127.0.0.1',port:4185}})
const base=server.resolvedUrls.local[0]
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
let page, requests=0, mode='ok', city='Taipei'
const role=(type,name)=>page.getByRole(type,{name,exact:true})
const btn=name=>role('button',name)
const click=name=>btn(name).click()
const slider=name=>role('slider',name+' temperature')
const open=()=>click('Weather styling')
const check=()=>role('checkbox','Style outfits for the weather')
const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('dwear.weather.v1')))
const look=()=>page.locator('main [aria-live] img').evaluateAll(list=>list.map(i=>i.alt))
const waitText=pattern=>page.getByText(pattern).first().waitFor()
async function shot(name){
  await page.mouse.move(0,0)
  await page.waitForTimeout(600)
  await page.evaluate(async()=>{
    await Promise.all([...document.images].filter(i=>i.src).map(i=>i.decode()))
    const root=document.documentElement
    const modal=document.querySelector('dialog[open]')
    if(root.scrollWidth>innerWidth||root.scrollHeight>innerHeight||modal&&modal.scrollWidth>modal.clientWidth+1)throw Error('Overflow')
    const entry=document.querySelector('[aria-label="Weather styling"]')
    if(entry && (entry.getBoundingClientRect().right>innerWidth||entry.getBoundingClientRect().left<0))throw Error('Weather clipped')
  })
  await page.screenshot({path:out+'/'+name+'.png'})
}
async function setup(width=1440,height=900,touch=false){
  page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch})
  page.setDefaultTimeout(6000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addInitScript(()=>{
    window.geoCalls=0
    Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(ok,fail){
      window.geoCalls++
      if(window.granted)ok({coords:{latitude:25.03988,longitude:121.55977}})
      else fail({code:1})
    }}})
    const orig=window.fetch
    window.fetch=(url,options)=>{
      if(window.failure==='network')return Promise.reject(new TypeError('offline'))
      if(window.failure==='timeout')return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new DOMException('timed out','AbortError'))))
      return orig(url,options)
    }
  })
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url())
    if(request.url().startsWith(base)||url.protocol==='blob:')return route.continue()
    assert.equal(request.method(),'GET')
    assert.equal(request.postData(),null)
    if(url.hostname==='geocoding-api.open-meteo.com'){
      const name=url.searchParams.get('name')
      return route.fulfill({json:{results:[{name,country:name==='Taipei'?'Taiwan':'Japan',latitude:name==='Taipei'?25.04:35.68,longitude:name==='Taipei'?121.56:139.69}]}})
    }
    assert.equal(url.hostname,'api.open-meteo.com')
    assert.equal(url.searchParams.get('timezone'),'auto')
    assert.equal(url.searchParams.get('daily'),'temperature_2m_min,temperature_2m_max,weather_code')
    requests++
    city=url.searchParams.get('latitude')==='25.04'?'Taipei':'Tokyo'
    const timezone=city==='Taipei'?'Asia/Taipei':'Asia/Tokyo'
    const date=await page.evaluate(zone=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(new Date()),timezone)
    await route.fulfill({json:{timezone,daily:{time:[date],temperature_2m_min:[mode==='bad'?null:city==='Taipei'?23:6],temperature_2m_max:[city==='Taipei'?31:13],weather_code:[city==='Taipei'?0:61]}}})
  })
  await page.goto(base+'#/today')
  await btn('Weather styling').waitFor()
}
async function search(name){
  await role('searchbox','City').fill(name)
  await click('Search city')
  await page.getByRole('button',{name:new RegExp('^'+name+',')}).click()
  await waitText(/Updated/)
}
async function manual(low,high){
  await click('Manual')
  const set=async (name,value)=>slider(name).evaluate((el,val)=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,val)
    el.dispatchEvent(new Event('input',{bubbles:true}))
  },value)
  await set('Minimum',-10)
  await set('Maximum',high)
  await set('Minimum',low)
  await check().check()
}
try {
  assert.equal(new URL(base).pathname,'/DWear/')
  await setup()
  assert.equal(requests,0)
  await open()
  await click('Use my location')
  await waitText(/Location unavailable/)
  await shot('location-denied')
  await page.evaluate(()=>window.granted=true)
  await click('Use my location')
  await waitText(/Updated/)
  assert.equal(city,'Taipei')
  await search('Taipei')
  await check().check()
  await shot('auto')
  await click('Apply')
  await waitText(/23° – 31°C/)
  const count=requests
  await page.reload()
  await waitText(/23° – 31°C/)
  assert.equal(requests,count)
  assert.equal(await page.evaluate(()=>window.geoCalls),0)
  await open()
  await click('Refresh')
  await waitText(/Updated/)
  assert.equal(requests,count+1)
  await search('Tokyo')
  await click('Cancel')
  assert.equal((await saved()).auto.zone,'Asia/Taipei')
  await open()
  await search('Tokyo')
  await click('Apply')
  await waitText(/6° – 13°C/)
  assert.equal((await saved()).auto.zone,'Asia/Tokyo')
  pass('Mock forecast, consent, denial, city search, cache, refresh, location change and cancel')
  await page.evaluate(()=>{
    const s=JSON.parse(localStorage.getItem('dwear.weather.v1'))
    s.auto.updated-=86400000
    s.auto.date=new Intl.DateTimeFormat('sv-SE',{timeZone:s.auto.zone}).format(s.auto.updated)
    localStorage.setItem('dwear.weather.v1',JSON.stringify(s))
  })
  const prior=requests
  await page.reload()
  await waitText(/6° – 13°C/)
  assert.equal(requests,prior+1)
  pass('Previous local day expires and refetches on return')
  await open()
  for(const [failure,pattern] of [['network',/Weather unavailable/],['timeout',/Request timed out/],['bad',/Invalid or outdated/]]){
    await page.evaluate(f=>window.failure=f,failure)
    mode=failure
    await click('Refresh')
    await page.getByRole('alert').waitFor({timeout:13000})
    assert.match(await page.getByRole('alert').innerText(),pattern)
    if(failure==='network')await shot('error-fallback')
  }
  mode='ok'
  await page.evaluate(()=>window.failure='')
  await click('Manual')
  await slider('Minimum').press('Home')
  await slider('Maximum').press('End')
  assert.equal(await slider('Minimum').inputValue(),'-10')
  assert.equal(await slider('Maximum').inputValue(),'45')
  await slider('Minimum').press('End')
  await slider('Maximum').press('Home')
  assert.equal(await slider('Maximum').inputValue(),'45')
  await slider('Minimum').press('ArrowLeft')
  assert.equal(await slider('Minimum').inputValue(),'44')
  await click('Runs hot')
  await click('Cancel')
  assert.equal((await saved()).mode,'Auto')
  assert.equal((await saved()).offset,0)
  pass('Network, timeout, malformed response, Manual fallback, keyboard endpoints and cancel')
  await open()
  await manual(28,34)
  await click('Runs hot')
  await click('Apply')
  await waitText(/28° – 34°C/)
  assert.equal((await look())[0],'Knit Polo')
  await shot('hot')
  await click('Lock top')
  await open()
  await manual(4,9)
  await click('Runs cold')
  await shot('manual')
  await click('Apply')
  await waitText(/Locked piece/)
  await click('Random outfit')
  assert.equal((await look())[0],'Knit Polo')
  await shot('locked')
  await click('Lock top')
  await click('Random outfit')
  await waitText(/Bring /)
  await shot('cold')
  const kept=await look()
  await page.reload()
  await waitText(/4° – 9°C/)
  assert.deepEqual(await look(),kept)
  assert.equal((await saved()).offset,-3)
  const outfits=()=>page.locator('aside button:has(img), main [aria-live]').evaluateAll(list=>list.map(el=>[...el.querySelectorAll('img')].map(i=>i.alt).join('|')))
  for(const label of ['Random daily pick 1','Random daily pick 2','Random outfit']){
    await click(label)
    assert.equal(new Set(await outfits()).size,3)
  }
  pass('Smart Random, three distinct looks, optional coat, lock warning and daily persistence')
  await open()
  await check().uncheck()
  await click('Apply')
  await click('Random outfit')
  assert.equal(await page.locator('main [role=status]').count(),0)
  assert.equal((await saved()).enabled,false)
  await open()
  await manual(12,26)
  await click('Normal')
  await click('Apply')
  await waitText(/Layer with/)
  await shot('swing')
  await role('combobox','Collection').selectOption('personal')
  await waitText(/Ready for a look/)
  assert.equal(await page.locator('main img').count(),0)
  await shot('insufficient')
  pass('Opt-out, layering, personal empty state with weather enabled')
  await page.close()
  for (const [name,width,height] of [['iphone',390,844],['ipad-portrait',820,1180],['ipad-landscape',1180,820],['desktop',1440,900]]) {
    await setup(width,height,name!=='desktop')
    await open()
    await manual(15,26)
    if (name==='iphone') {
      const rect=await slider('Minimum').boundingBox()
      const x=rect.x+12+(rect.width-24)*25/55,y=rect.y+24
      const session=await page.context().newCDPSession(page)
      for(const [type,dx] of [['touchStart',0],['touchMove',-26],['touchEnd',-26]]){
        await session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+dx,y}]})
      }
      await session.detach()
      assert.ok(Number(await slider('Minimum').inputValue())<15)
    }
    await shot(name+'-manual')
    await click('Apply')
    await shot(name+'-today')
    await open()
    await click('Auto')
    await search('Taipei')
    await shot(name+'-auto')
    await click('Apply')
    await role('link','Wardrobe').click()
    await page.emulateMedia({reducedMotion:'reduce'})
    await shot(name+'-wardrobe')
    assert.equal(await page.locator('section [aria-pressed=true]').evaluate(e=>getComputedStyle(e).transitionDuration),'0s')
    await page.close()
    pass(name+' weather layouts, /DWear/ and reduced motion')
  }
  assert.deepEqual(errors,[])
  pass('No console/page errors or unexpected requests in mocked flows')
} catch(e) {
  await page?.screenshot({path:out+'/diagnostic.png'}).catch(()=>{})
  throw e
} finally {
  await writeFile(out+'/results.json',JSON.stringify({browser:browser.version(),mock:true,results,errors},null,2))
  await browser.close()
  await server.close()
}
