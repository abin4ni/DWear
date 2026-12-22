// Run against the isolated guest-test preview (--base / --port 4297).
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
const dir = resolve('../DWear.local/ProjectArchive/DWear/V0.6/V0.6-C.1/Screenshots')
const base = 'http://127.0.0.1:4297/'
const browser = await chromium.launch({channel:'chrome'})
const page = await browser.newPage({hasTouch:true})
const errors=[]
page.setDefaultTimeout(3500)
page.on('pageerror', e=>{console.log(e.message);errors.push('runtime')})
page.on('console', m=>{if(m.type()==='error'){console.log(m.text().slice(0,120));errors.push('console')}})
await page.route('**/*',r=>{
  const url=r.request().url()
  if(url.startsWith(base))return r.continue()
  if(url.startsWith('blob:'))return r.continue()
  errors.push('external request')
  return r.abort()
})
const btn=name=>page.getByRole('button',{name,exact:true})
const click=name=>btn(name).click()
const shot=name=>page.screenshot({path:resolve(dir,name+'.png')})
const track=page.locator('[data-track]')
const current=track.locator('[aria-pressed=true]')
const root=page.locator('[data-scroll-root]')
const wait=n=>page.waitForTimeout(n)
const viewport=(width,height)=>page.setViewportSize({width,height})
const pass=name=>console.log('PASS',name)

const gallery=page.locator('[aria-label="Current outfit"]')
const idle=()=>page.locator('[aria-label="Current outfit"][aria-busy=false]').waitFor()
const piece=s=>gallery.locator('[data-part='+s+']:not([data-change=in])')
const names=l=>l.locator('img').evaluateAll(list=>list.map(i=>i.alt))
const look=async()=>{await idle();return names(gallery)}
const locked=s=>btn('Lock '+s).getAttribute('aria-pressed')
const go=async route=>{
  await page.goto(base+'#/'+route)
  await page.locator('[data-page='+route[0].toUpperCase()+route.slice(1)+']').waitFor()
}
const dialog=page.locator('dialog[open]')
const closed=()=>dialog.waitFor({state:'hidden'})
const source=s=>page.getByRole('combobox',{name:'Collection'}).selectOption(s)
const random=async()=>{await click('Random outfit');await idle()}
async function layout(){
  for(const [w,h] of [[320,568],[390,844],[430,932],[767,900],[768,900],[820,1180],[1180,820],[1440,900]]){
    await viewport(w,h)
    await root.evaluate(e=>e.scrollTop=0)
    await wait(290)
    await shot('Today-'+w)
    assert(await root.evaluate(e=>e.scrollWidth<=e.clientWidth && document.documentElement.scrollWidth<=innerWidth))
    assert(await gallery.locator('img').evaluateAll(imgs=>imgs.every(i=>getComputedStyle(i).objectFit==='contain'&&i.naturalWidth)))
    for(const b of [btn('Wear today'),btn('Random outfit'),btn('Favorite outfit')]){
      assert(await b.evaluate(e=>{
        const r=e.getBoundingClientRect()
        return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      }),w+' blocked '+await b.innerText())
    }
    await piece('top').press('Enter')
    await dialog.waitFor()
    assert((await dialog.locator('img').first().boundingBox()).height>(await piece('top').boundingBox()).height)
    await page.keyboard.press('Escape')
    await closed()
    await page.waitForFunction(()=>document.activeElement.dataset.part==='top')
    await root.evaluate(e=>e.scrollTop=e.scrollHeight)
    await click('Explore more looks')
    await click('Explore more looks')
    pass(w+'x'+h+' contain, overflow, action hit tests, keyboard focus, scroll')
  }
}

async function motion(){
  await viewport(390,844)
  await root.evaluate(e=>e.scrollTop=0)
  await click('Lock top')
  const before=await look()
  const fixed=await piece('top').boundingBox()
  await page.evaluate(()=>{
    window.writes=0
    const proto=IDBDatabase.prototype, tx=proto.transaction
    proto.transaction=function(...args){
      if(args[1]==='readwrite')window.writes++
      return tx.apply(this,args)
    }
  })
  let requests=0
  const count=()=>requests++
  page.on('request',count)
  await shot('Random-0')
  await click('Random outfit')
  await page.waitForFunction(()=>document.querySelector('[data-change=in]')?.style.transform)
  for(let i=1;i<=3;i++){
    await shot('Random-'+i)
    assert.deepEqual(await piece('top').boundingBox(),fixed)
    assert.equal(await piece('top').getAttribute('data-change'),null)
    console.log('Frame',i,await gallery.locator('[data-change]').evaluateAll(es=>es.map(e=>e.dataset.part+' '+e.dataset.change+' '+getComputedStyle(e).opacity)))
  }
  await idle()
  await shot('Random-4')
  page.off('request',count)
  assert(requests<=1)
  assert.equal(await page.evaluate(()=>window.writes),0)
  assert.notDeepEqual(await look(),before)
  assert.equal(await piece('bottom').evaluate(e=>getComputedStyle(e).opacity),'1')
  pass('locked top stationary, lower changes, IDB writes 0, HTTP requests '+requests)
  await page.evaluate(()=>{
    const decode=HTMLImageElement.prototype.decode
    HTMLImageElement.prototype.decode=function(){
      HTMLImageElement.prototype.decode=decode
      return new Promise(resolve=>{window.resume=resolve})
    }
  })
  await click('Random outfit')
  await page.waitForFunction(()=>window.resume)
  for(let i=0;i<4;i++)await click('Random outfit')
  await page.waitForFunction(()=>document.querySelector('[data-change=in]')?.style.transform)
  await click('Random outfit')
  const last=await gallery.locator('[data-change=in] img').getAttribute('alt')
  await idle()
  await page.evaluate(()=>window.resume())
  await wait(500)
  assert.equal((await look())[1],last)
  await click('Random outfit')
  await go('wardrobe')
  await wait(490)
  await go('today')
  assert.equal((await look())[1],last)
  await page.evaluate(()=>{
    const decode=HTMLImageElement.prototype.decode
    HTMLImageElement.prototype.decode=function(){
      HTMLImageElement.prototype.decode=decode
      return Promise.reject(new Error('decode fixture'))
    }
  })
  await random()
  await page.getByText(/Image unavailable/).waitFor()
  assert.equal((await look())[1],last)
  pass('decode failure retains current look')
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.evaluate(()=>{
    window.moved=false
    new MutationObserver(ms=>{if(ms.some(m=>m.target.dataset.part))window.moved=true})
      .observe(document.querySelector('[aria-label="Current outfit"]'),{attributes:true,attributeFilter:['style'],subtree:true})
  })
  await random()
  assert.notEqual((await look())[1],last)
  assert.equal(await page.evaluate(()=>window.moved),false)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await click('Lock top')
  pass('late decode, repeated taps, interrupted timeline, unmount, reduced motion')
}
async function focus(){
  await viewport(1180,820)
  await piece('top').click()
  await click('Lock')
  await piece('bottom').click()
  await dialog.waitFor()
  assert((await dialog.locator('img').first().boundingBox()).height>(await piece('bottom').boundingBox()).height)
  await shot('Focus')
  const before=await look()
  await dialog.locator('button:has(img)').first().click()
  const next=await look()
  assert.notEqual(before[1],next[1])
  assert.deepEqual(before.filter((_,i)=>i!==1),next.filter((_,i)=>i!==1))
  assert.equal(await locked('top'),'true')
  await piece('bottom').click()
  await page.mouse.click(2,2)
  await closed()
  await click('Explore more looks')
  const picks=page.locator('main section button:has(img)')
  const list=await picks.allTextContents()
  assert.equal(new Set(list).size,3)
  assert.deepEqual(await look(),next)
  await root.evaluate(e=>e.scrollTop=e.scrollHeight)
  await wait(220)
  await shot('Explore')
  await picks.first().click()
  assert.equal((await look()).join(' · '),list[0])
  assert.equal((await look())[0],before[0])
  await piece('top').click()
  await click('Unlock')
  await piece('top').click()
  await click('View in Wardrobe')
  await current.waitFor()
  await page.getByRole('heading',{name:before[0]}).waitFor()
  await go('today')
  pass('focus, replace one, backdrop, unlock, 3 distinct constrained picks, exact Wardrobe return')
}
async function style(){
  await viewport(390,844)
  for(const [group,slot] of [['Tops','top'],['Outerwear','outerwear'],['Shoes','shoes'],['Bottoms','bottom']]){
    await go('wardrobe')
    await click(group)
    await wait(450)
    await current.click()
    await dialog.waitFor()
    if(slot==='top')await shot('Style-1')
    const name=await dialog.locator('img').first().getAttribute('alt')
    await click('Style this piece')
    await idle()
    assert.equal(new URL(page.url()).hash,'#/today')
    assert.equal(await locked(slot),'true')
    assert.equal((await names(piece(slot)))[0],name)
    if(slot==='top'){await wait(480);await shot('Style-2')}
    await random()
    assert.equal((await names(piece(slot)))[0],name)
    if(slot==='shoes')await shot('Style-3')
    pass(group+' pinned via Focus, retained on Random')
  }
  const all=await look()
  await page.reload()
  assert.deepEqual(await look(),all)
  await click('Explore more looks')
  await page.getByText(/No other looks/).waitFor()
  await click('Explore more looks')
  for(const s of ['top','bottom','outerwear','shoes']){
    assert.equal(await locked(s),'true')
    await click('Lock '+s)
  }
  await go('wardrobe')
  await go('today')
  assert.equal(await locked('bottom'),'false')
  pass('reload, no candidates with all locks, intent consumed once')
}
async function records(){
  await viewport(1180,820)
  const chosen=page.locator('main a[href="#/journal"]')
  const first=await look()
  await click('Favorite outfit')
  await page.locator('[aria-label="Favorite outfit"][aria-pressed=true]').waitFor()
  await random()
  assert.equal(await chosen.count(),0)
  await click('Lock top')
  await go('collection')
  await page.locator('article [aria-haspopup=dialog]').click()
  await click('Use this look')
  assert.deepEqual(await look(),first)
  assert.equal(await locked('top'),'false')
  assert.equal(await btn('Favorite outfit').getAttribute('aria-pressed'),'true')
  await click('Wear today')
  await click('Confirm wear')
  await closed()
  await chosen.waitFor()
  await random()
  const next=await look()
  assert.notDeepEqual(next,first)
  assert.deepEqual(await names(chosen),first)
  await click('Wear today')
  await btn('Update entry').waitFor()
  await click('Cancel')
  assert.deepEqual(await names(chosen),first)
  await root.evaluate(e=>e.scrollTop=e.scrollHeight)
  await wait(220)
  await shot('Chosen')
  await chosen.click()
  await btn('Edit entry').waitFor()
  await shot('Journal')
  await go('today')
  await page.reload()
  assert.deepEqual(await look(),next)
  await click('Wear today')
  await click('Update entry')
  await closed()
  assert.deepEqual(await names(chosen),next)
  pass('no implicit record, exact recall clears conflicting locks, chosen independent, same-day cancel/update, Journal link and reload')
}
async function weather(){
  await click('Lock top')
  const before=await look()
  await click('Weather styling')
  await click('Manual')
  await page.getByLabel('Minimum temperature').press('Home')
  await page.getByRole('checkbox').check()
  await click('Apply')
  await page.getByText(/Cooler hours may call/).waitFor()
  assert.deepEqual(await look(),before)
  await random()
  assert.equal((await look()).length,4)
  assert.equal((await look())[0],before[0])
  const cold=await look()
  await page.evaluate(()=>{
    const zone='UTC',date=new Date().toISOString().slice(0,10)
    const auto={place:{latitude:0,longitude:0,label:'Fixture'},code:0,low:30,high:34,zone,date,updated:Date.now()}
    localStorage.setItem('dwear.weather.v1',JSON.stringify({mode:'Auto',enabled:true,offset:0,manual:{low:18,high:26},auto}))
  })
  await page.reload()
  await page.getByText(/may not suit the temperature/).waitFor()
  assert.deepEqual(await look(),cold)
  assert.equal(await locked('top'),'true')
  await random()
  assert.equal((await look()).length,3)
  await click('Weather styling')
  assert.equal(await btn('Auto').getAttribute('aria-pressed'),'true')
  await click('Manual')
  await page.getByRole('checkbox').uncheck()
  await click('Apply')
  await page.clock.setFixedTime(new Date(Date.now()+86400000))
  await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')))
  await page.locator('[aria-label="Lock top"][aria-pressed=false]').waitFor()
  assert.equal(await page.locator('main a[href="#/journal"]').count(),0)
  pass('manual cold + auto warm cache, mismatch keeps look, layering, day rollover drops pins and chosen')
}
// Simulate the result of a pull in the isolated Guest IndexedDB. Never call a transport.
async function change(first,count,remove=false,laundry=false){
  await page.evaluate(async ({first,count,remove,laundry})=>{
    const blob=await (await fetch('/demo/oxford.webp')).blob()
    const db=await new Promise(resolve=>{
      const req=indexedDB.open('dwear-wardrobe')
      req.onsuccess=()=>resolve(req.result)
    })
    const tx=db.transaction(['images','garments'],'readwrite')
    const store=tx.objectStore('garments')
    tx.objectStore('images').put(blob,'fixture')
    for(let i=first;i<first+count;i++){
      const id='rack-'+i
      if(remove){store.delete(id);continue}
      store.put({id,name:'Sample '+i,demo:false,category:i===0?'Bottoms':'Tops',subcategory:'',
        status:laundry?'Laundry':'Available',warmth:'Medium',color:'Blue',tags:['Sample'],sleeve:'Long',
        originalRef:'fixture',processedRef:'fixture',createdAt:10000+i,updatedAt:10000+i})
    }
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=reject})
    db.close()
    window.dispatchEvent(new Event('dwear:pull'))
  },{first,count,remove,laundry})
}

async function availability(){
  await viewport(820,1180)
  await click('Lock top')
  const demo=await look()
  await source('personal')
  await page.getByText(/Random needs an available top and bottom/).waitFor()
  await change(1,1)
  await page.getByText('Random needs an available bottom.').waitFor()
  await go('wardrobe')
  await current.click()
  await click('Style this piece')
  await btn('Release locks').waitFor()
  await page.getByText('Sample 1',{exact:true}).waitFor()
  await wait(450)
  await shot('Missing')
  await page.reload()
  await btn('Release locks').waitFor()
  await change(0,1)
  await idle()
  assert.equal(await locked('top'),'true')
  assert.deepEqual(await look(),['Sample 1','Sample 0'])
  await piece('bottom').click()
  await page.getByText(/No other available pieces/).waitFor()
  await click('Close')
  await click('Favorite outfit')
  await page.locator('[aria-label="Favorite outfit"][aria-pressed=true]').waitFor()
  await click('Wear today')
  await click('Confirm wear')
  await closed()
  await change(2,1)
  await change(1,1,false,true)
  await btn('Rebuild with available pieces').waitFor()
  await go('collection')
  await page.getByText(/Unavailable/).waitFor()
  await go('today')
  await click('Rebuild with available pieces')
  assert.deepEqual(await look(),['Sample 2','Sample 0'])
  await change(2,1,true)
  await btn('Rebuild with available pieces').waitFor()
  await page.reload()
  await btn('Rebuild with available pieces').waitFor()
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('main a img')).filter(i=>i.naturalWidth).length===2)
  assert.deepEqual(await names(page.locator('main a[href="#/journal"]')),['Sample 1','Sample 0'])
  await source('demo')
  assert.deepEqual(await look(),demo)
  assert.equal(await locked('top'),'true')
  pass('0/1 pairs, incomplete intent, no alternatives, laundry, unavailable Favorite, repair, deletion, snapshot and source isolation')
}
const suites={layout,motion,focus,style,records,weather,availability}
try{
  await go('today')
  await idle()
  for(const key of process.argv.length>2?process.argv.slice(2):Object.keys(suites)) await suites[key]()
  assert.deepEqual(errors,[])
  console.log('Chrome',browser.version(),'errors',errors)
}finally{await browser.close()}
