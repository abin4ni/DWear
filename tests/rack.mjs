import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
const dir = resolve('../DWear.local/ProjectArchive/DWear/V0.6/V0.6-B.1/Screenshots')
const base = 'http://127.0.0.1:4191/'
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
await page.addInitScript(()=>{
  window.liveUrls=new Set()
  const create=URL.createObjectURL, revoke=URL.revokeObjectURL
  URL.createObjectURL=blob=>{const u=create(blob);window.liveUrls.add(u);return u}
  URL.revokeObjectURL=u=>{window.liveUrls.delete(u);revoke(u)}
  const listeners=new Set(), observers=new Set()
  const listen=EventTarget.prototype.addEventListener
  EventTarget.prototype.addEventListener=function(type,fn,options){
    if(this instanceof Element && this.matches('[data-track]') && options?.signal)listeners.add(options.signal)
    return listen.call(this,type,fn,options)
  }
  window.ResizeObserver=class extends ResizeObserver{
    observe(node,...args){if(node.querySelector('[data-track]'))observers.add(this);super.observe(node,...args)}
    disconnect(){observers.delete(this);super.disconnect()}
  }
  window.resources=()=>[...listeners].filter(s=>!s.aborted).length+':'+observers.size+':'+window.liveUrls.size
})
await page.goto(base+'#/wardrobe')
await current.waitFor()

const selection=()=>current.getAttribute('aria-label')
const source=page.getByRole('combobox',{name:'Collection'})
const dialog=page.locator('dialog[open]')
const at=i=>page.locator('[data-index="'+i+'"][aria-pressed=true]').waitFor()
const index=async()=>Number(await current.getAttribute('data-index'))
async function geometry(){
  return track.evaluate(track=>{
    const path=document.querySelector('[data-rail] path:nth-of-type(2)')
    const [x0,y0,cx,cy,x1,y1]=path.getAttribute('d').match(/[\d.]+/g).map(Number)
    const box=track.getBoundingClientRect()
    let max=0
    for(const hook of track.querySelectorAll('[data-hook]')){
      const pt=new DOMPoint(0,0).matrixTransform(hook.getScreenCTM())
      const t=(pt.x-box.x-x0)/(x1-x0)
      const y=y0+2*(cy-y0)*t*(1-t)
      max=Math.max(max,Math.abs(pt.y-box.y-y))
    }
    return {max,rail:path.getAttribute('d'),count:track.children.length,down:y0===y1&&cy>y0}
  })
}
async function layout(){
  let max=0
  for(const [w,h] of [[320,568],[390,844],[430,932],[767,900],[768,900],[820,1180],[1180,820],[1440,900]]){
    await viewport(w,h)
    await page.waitForFunction(()=>Number(document.querySelector('[data-rail] path').getAttribute('d').split(' ')[4])===innerWidth/2)
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    const g=await geometry()
    console.log(w,h,JSON.stringify(g))
    max=Math.max(max,g.max)
    assert.ok(g.down&&g.count<=9)
    assert.ok(await root.evaluate(n=>n.scrollWidth<=n.clientWidth+1))
    assert.ok(await current.evaluate(b=>{
      const img=b.querySelector('img'),r=img.getBoundingClientRect()
      const dock=document.querySelector('#root > nav')
      return getComputedStyle(img).objectFit==='contain'&&r.left>=0&&r.right<=innerWidth&&r.bottom<=(dock.clientHeight?dock.getBoundingClientRect().top:innerHeight)
    }))
    await shot('Rack-'+w)
    await current.click()
    await dialog.waitFor()
    if([390,820,1440].includes(w))await shot('Focus-'+w)
    await page.keyboard.press('Escape')
    await page.waitForFunction(()=>document.activeElement?.matches('[data-track] button[aria-pressed=true]'))
    const name=await selection()
    await click('Grid')
    await page.waitForFunction(()=>[...document.querySelectorAll('[data-tile] img')].some(img=>img.naturalWidth))
    await wait(150)
    assert.ok(await root.evaluate(n=>n.scrollWidth<=n.clientWidth+1))
    if([390,820,1440].includes(w))await shot('Grid-'+w)
    assert.equal(await page.locator('main button[aria-pressed=true] strong').innerText(),name)
    await click('Rack')
    assert.equal(await selection(),name)
  }
  assert.ok(max<=1,'position error '+max)
  pass('8 viewports, resize, rack/grid state, Focus return and <=1px hooks')
}
async function filters(){
  await viewport(390,844)
  await click('Tops')
  await click('Filter')
  await page.getByLabel('Search wardrobe').fill('shirt')
  await page.getByLabel('Availability').selectOption('Available')
  await page.getByLabel('Sort by').selectOption('name')
  await click('Apply')
  assert.equal(await track.locator('button').count(),2)
  await click('Grid')
  const list=page.locator('main button strong')
  assert.deepEqual(await list.allTextContents(),['Oxford Shirt','Poplin Shirt'])
  await list.last().click()
  await page.getByText('Never worn').waitFor()
  await click('Close')
  await click('Rack')
  assert.equal(await selection(),'Poplin Shirt')
  await click('Filter (3)')
  await page.getByLabel('Search wardrobe').fill('no such piece')
  await click('Apply')
  await click('Clear filters')
  await click('Shoes')
  assert.equal(await track.locator('button').count(),1)
  assert.equal(await track.locator('[data-hook]').count(),0)
  await click('Bottoms')
  assert.equal(await track.locator('[data-kind=Bottoms]').count()>0,true)
  await click('All')
  pass('1/2/3–7, filters, name sort, empty, source, grid selection and shoe stand')
}
async function motion(){
  await viewport(820,1180)
  await page.waitForFunction(()=>document.querySelector('[data-rail] path').getAttribute('d').includes('Q 410 '))
  const initial=await geometry()
  const box=await track.boundingBox()
  const y=box.y+box.height*.44
  const mouse=page.mouse
  let max=0
  async function frame(n){
    const g=await geometry()
    assert.equal(g.rail,initial.rail)
    max=Math.max(max,g.max)
    console.log('frame',n,'time',Math.round(await page.evaluate(()=>performance.now())),'index',await index())
    await shot('Frame-'+String(n).padStart(2,'0'))
  }
  await mouse.move(410,y)
  await mouse.down()
  await frame(1)
  await mouse.move(320,y,{steps:4})
  await frame(2)
  await mouse.move(180,y,{steps:5})
  await frame(3)
  await mouse.move(270,y,{steps:4})
  await frame(4)
  await mouse.move(306,y,{steps:3})
  await mouse.up()
  await frame(5)
  await frame(6)
  await wait(510)
  await frame(7)
  assert.ok(max<=1)
  assert.equal(await dialog.count(),0)
  console.log('motion max contact error',max)
  await click('Next piece')
  await wait(75)
  await mouse.move(410,y)
  await mouse.down()
  await mouse.move(630,y,{steps:6})
  await wait(120)
  await mouse.up()
  await wait(640)
  assert.equal(await dialog.count(),0)
  const before=await index()
  await click('Next piece')
  await click('Next piece')
  await click('Previous piece')
  await at(before+1)
  await current.press('ArrowLeft')
  await at(before)
  const side=track.locator('[data-index="'+(before+1)+'"]')
  await side.click({position:{x:Math.round((await side.boundingBox()).width*.66),y:110}})
  await at(before+1)
  pass('drag, reversal, interrupted spring, rapid arrows, keyboard, side click, no accidental focus')
  await viewport(390,844)
  await page.waitForFunction(()=>document.querySelector('[data-rail] path').getAttribute('d').includes('Q 195 '))
  const cdp=await page.context().newCDPSession(page)
  const touch=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:points.map(([x,y],id)=>({x,y,id}))})
  const start=await index()
  await touch('Start',[195,456]);await touch('Move',[192,360]);await touch('End')
  await touch('Start',[195,456]);await touch('Move',[92,456]);await touch('Start',[92,456],[250,470]);await touch('End')
  await touch('Start',[195,456]);await touch('Move',[105,456]);await touch('Cancel')
  await wait(560)
  assert.equal(await index(),start)
  await touch('Start',[210,456]);await touch('Move',[166,456]);await touch('Move',[60,456]);await touch('End')
  await wait(650)
  const after=await index()
  assert.ok(after>start&&after<=start+3)
  assert.equal(await dialog.count(),0)
  console.log('flick',start,after)
  await page.emulateMedia({reducedMotion:'reduce'})
  await click('Previous piece')
  assert.equal(await index(),after-1)
  await touch('Start',[210,456]);await touch('Move',[65,456]);await touch('End')
  assert.equal(await index(),after)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await mouse.move(195,400);await mouse.down();await mouse.move(115,400)
  await page.evaluate(()=>document.querySelector('header button[aria-label=Menu]').click())
  await dialog.waitFor()
  await mouse.up()
  await click('Close')
  assert.equal(await index(),after)
  assert.equal(await track.getAttribute('data-dragging'),null)
  pass('vertical, multi-touch and pointer cancellation, touch flick, reduced motion and modal interruption')
}
// Simulate the result of a pull in the isolated Guest IndexedDB. Never call a transport.
async function change(first,count,remove=false){
  await page.evaluate(async ({first,count,remove})=>{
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
        status:'Available',warmth:'Medium',color:'Blue',tags:['Sample'],sleeve:'Long',
        originalRef:'fixture',processedRef:'fixture',createdAt:10000+i,updatedAt:10000+i})
    }
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=reject})
    db.close()
    window.dispatchEvent(new Event('dwear:pull'))
  },{first,count,remove})
}
async function data(){
  await viewport(390,844)
  await source.selectOption('personal')
  await page.getByText('Your wardrobe is empty').waitFor()
  await change(0,1)
  await at(0)
  assert.equal(await track.locator('button').count(),1)
  await change(1,1)
  await at(1)
  assert.equal(await selection(),'Sample 0')
  await page.locator('#root > nav').getByText('Today').click()
  await click('Wear today')
  await click('Confirm wear')
  await dialog.waitFor({state:'hidden'})
  await page.locator('#root > nav').getByText('Wardrobe').click()
  await current.click()
  await page.getByText(/Worn 1 time/).waitFor()
  await change(0,1,true)
  await dialog.waitFor({state:'hidden'})
  await at(0)
  assert.equal(await selection(),'Sample 1')
  await change(2,4)
  await at(4)
  await page.mouse.move(190,425)
  await page.mouse.down()
  await page.mouse.move(315,425,{steps:4})
  await change(6,1)
  await at(5)
  await page.mouse.up()
  assert.equal(await selection(),'Sample 1')
  await change(1,1,true)
  await at(4)
  assert.equal(await selection(),'Sample 2')
  await click('Grid')
  await page.locator('[data-tile] strong').last().click()
  await click('Edit / Delete')
  await page.getByLabel('Name',{exact:true}).fill('Edited sample')
  await click('Save changes')
  await dialog.waitFor({state:'hidden'})
  await page.locator('[data-tile][aria-pressed=true]').getByText('Edited sample').waitFor()
  await click('Rack')
  assert.equal(await selection(),'Edited sample')
  await source.selectOption('demo')
  await page.waitForFunction(()=>window.liveUrls.size===0)
  assert.equal(await page.getByText('Edited sample').count(),0)
  pass('empty, 1/2/5/6, Journal wear, Focus deletion, sync during drag, neighbor, edit, Demo cleanup')
}
async function performanceTest(){
  await viewport(1440,900)
  await source.selectOption('personal')
  await change(0,7,true)
  await page.getByText('Your wardrobe is empty').waitFor()
  await change(100,300)
  await page.locator('progress[max="300"]').waitFor()
  await wait(350)
  await page.evaluate(()=>{
    window.costs=[]
    window.frames=[]
    window.monitor=new PerformanceObserver(list=>window.costs.push(...list.getEntries().map(t=>t.duration)))
    window.monitor.observe({type:'longtask'})
    function frame(t){window.frames.push(t);window.frame=requestAnimationFrame(frame)}
    window.frame=requestAnimationFrame(frame)
  })
  for(let i=0;i<6;i++){
    await click('Next piece')
    await wait(230)
  }
  await wait(620)
  const stats=await page.evaluate(()=>{
    cancelAnimationFrame(window.frame)
    window.monitor.disconnect()
    const t=window.frames
    const dt=t.slice(1).map((v,i)=>v-t[i]).sort((a,b)=>a-b)
    return {frames:t.length,meanFPS:1000*dt.length/(t.at(-1)-t[0]),p50:dt[Math.floor(dt.length*.5)],
      p95:dt[Math.floor(dt.length*.95)],max:dt.at(-1),longTasks:window.costs,resources:window.resources()}
  })
  console.log('300 fixture rows',JSON.stringify(stats))
  assert.ok(await track.locator('button').count()<=9)
  assert.ok(await index()>=5)
  await click('Grid')
  await page.locator('[data-tile] img').first().waitFor()
  const images=await page.locator('[data-tile] img').count()
  console.log('grid mounted images',images)
  assert.ok(images<100)
  const tile=page.locator('[data-tile]').last()
  await tile.scrollIntoViewIfNeeded()
  await tile.click()
  const scroll=await root.evaluate(r=>r.scrollTop)
  await click('Close')
  assert.equal(await root.evaluate(r=>r.scrollTop),scroll)
  const name=await tile.locator('strong').innerText()
  await click('Rack')
  assert.equal(await selection(),name)
  const prior=await page.evaluate(()=>[...window.liveUrls])
  await click('Previous piece')
  await page.getByRole('link',{name:'Journal',exact:true}).click()
  await wait(650)
  assert.equal(await page.evaluate(urls=>urls.filter(u=>window.liveUrls.has(u)).length,prior),0)
  assert.ok(await page.evaluate(()=>window.resources().startsWith('0:0:')&&[...window.liveUrls].every(u=>[...document.images].some(img=>img.src===u))))
  console.log('after navigation',await page.evaluate(()=>window.resources()))
  pass('bounded rack, lazy grid, last tile, scroll and disposal mid-spring')
}
const suites={layout,filters,motion,data,performanceTest}
try {
  for(const key of process.argv.length>2?process.argv.slice(2):Object.keys(suites)){
    try{
      await page.reload()
      await current.waitFor()
      await suites[key]()
    }catch(e){console.error('FAIL',key,e.message,e.stack.split('\n').filter(l=>l.includes('at ')).slice(-3));process.exitCode=1}
  }
  console.log('Chrome',browser.version(), 'errors',errors)
  assert.deepEqual(errors,[])
} finally {await browser.close()}
