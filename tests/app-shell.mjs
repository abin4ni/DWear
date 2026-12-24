// Run after vite build --mode guest-test --base / and vite preview --mode guest-test --base / --port 4191.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const out = resolve('../DWear.local/ProjectArchive/DWear/V0.6/V0.6-B.1/Screenshots')
const base = 'http://127.0.0.1:4191/'
const browser = await chromium.launch({channel: 'chrome'})
const errors = []
const pass = label => console.log('PASS', label)
const ctx = await browser.newContext({hasTouch:true})
await ctx.route('**/*', r => {
  if (r.request().url().startsWith(base) || r.request().url().startsWith('blob:')) return r.continue()
  errors.push('external request')
  return r.abort()
})
const page = await ctx.newPage()
page.setDefaultTimeout(4500)
page.on('console', m=>{if(m.type()==='error') errors.push('console error')})
page.on('pageerror', e=>errors.push(e.message))
const button = name => page.getByRole('button',{name,exact:true})
const click = name => button(name).click()
const root = page.locator('[data-scroll-root]')
const at = name => page.locator('[data-page="'+name+'"]').waitFor()
const pages = ['Today','Wardrobe','Collection','Journal']
const go = async name => {
  await page.locator('nav:visible').getByText(name,{exact:true}).click()
  await at(name)
}
const shot = async name => {
  await page.waitForTimeout(560)
  await page.screenshot({path:resolve(out,name+'.png')})
}
const closed = () => page.locator('dialog[open]').waitFor({state:'hidden'})
const source = page.getByRole('combobox',{name:'Collection'})
const photo = page.getByAltText('Processed photo')
async function routes() {
  await page.goto(base)
  await at('Today')
  for(const name of pages) {
    await page.goto(base+'#/'+name.toLowerCase())
    await page.reload()
    await at(name)
  }
  await page.goBack()
  await at('Collection')
  await page.goForward()
  await at('Journal')
  await page.goto(base+'#/invalid')
  await at('Today')
  await go('Wardrobe')
  await page.getByLabel('DWear home').click()
  await at('Today')
  await click('Search')
  await page.getByRole('searchbox').fill('jeans')
  await page.locator('dialog button:has(img)').first().click()
  await at('Wardrobe')
  pass('default, deep links, refresh, back/forward, invalid, logo, search')
}
async function favorites() {
  await page.goto(base+'#/today')
  await page.reload()
  await click('Favorite outfit')
  await page.locator('[aria-label="Favorite outfit"][aria-pressed=true]').waitFor()
  await click('Wear today')
  await click('Confirm wear')
  await closed()
  await go('Collection')
  await page.reload()
  await page.locator('article [aria-haspopup=dialog]').click()
  await click('Use this look')
  await at('Today')
  assert.equal(await button('Favorite outfit').getAttribute('aria-pressed'),'true')
  await go('Collection')
  await source.selectOption('personal')
  await page.getByText('Tap the heart').waitFor()
  await source.selectOption('demo')
  await click('Remove favorite')
  await page.getByText('Tap the heart').waitFor()
  await go('Journal')
  await click('Insights')
  await click('Calendar')
  await button('Edit entry').waitFor()
  pass('favorite persisted, reload, recall, empty, source isolation, removal, journal and Insights')
}
async function editor() {
  await page.goto(base)
  await page.reload()
  for(const [i,name] of ['Today','Collection','Journal','Wardrobe'].entries()) {
    await go(name)
    await click('Add clothing')
    await click('Close')
    await closed()
    await at(name)
    assert.ok(await button('Add clothing').evaluate(b=>b===document.activeElement))
    await click('Add clothing')
    await page.getByLabel('Photo library').setInputFiles('public/demo/'+['polo','chinos','crew','denim'][i]+'.webp')
    await photo.waitFor()
    if(i===0){
      await click('Open Studio Edit')
      await click('Crop')
      await button('Crop left top').press('Shift+ArrowRight')
      await click('Apply crop')
      await photo.waitFor()
      await page.getByLabel('Remove background').check()
      await photo.waitFor()
      await click('Close')
      await button('Discard').waitFor()
      await click('Cancel')
      await click('Continue to details')
    }
    await page.getByLabel('Name',{exact:true}).fill('Test '+name)
    await page.getByRole('combobox',{name:'Category',exact:true}).selectOption(i%2?'Bottoms':'Tops')
    await click('Add to wardrobe')
    await closed()
    await at(name)
    await page.getByText('Saved locally').waitFor()
    if (i<2) assert.equal(await source.inputValue(),'demo')
    if(i===0) {
      await page.getByText('View piece').click()
      await at('Wardrobe')
      assert.equal(await source.inputValue(),'personal')
      await source.selectOption('demo')
    }
    pass(name+' add, save, return, cancel and focus')
  }
  await button('Edit clothing').getByText('Test Wardrobe').waitFor()
  await go('Today')
  await click('Favorite outfit')
  await page.locator('[aria-label="Favorite outfit"][aria-pressed=true]').waitFor()
  await go('Collection')
  await page.locator('article [aria-haspopup=dialog]').waitFor()
  await go('Wardrobe')
  await click('Tops')
  await click('Add clothing')
  await page.keyboard.press('Escape')
  await closed()
  assert.equal(await button('Tops').getAttribute('aria-pressed'),'true')
  // Invalidate both possible tops using the normal editor.
  for(let i=0;i<2;i++){
    await click('Edit clothing')
    await page.getByRole('combobox',{name:'Status',exact:true}).selectOption('Laundry')
    await click('Save changes')
    await closed()
    if(!i) {
      await click('Tops')
      const other = page.locator('[data-track] button[aria-pressed=false]').first()
      const name = await other.getAttribute('aria-label')
      await other.click()
      await button(name).and(page.locator('[aria-pressed=true]')).waitFor()
    }
  }
  await go('Collection')
  await page.getByText('Unavailable').waitFor()
  await go('Wardrobe')
  await click('Tops')
  for(let i=0;i<2;i++){
    await click('Edit clothing')
    await click('Delete piece')
    await click('Delete')
    await closed()
    await click('Tops')
  }
  await go('Collection')
  await page.getByText('Unavailable').click()
  assert.ok(await button('Use this look').isDisabled())
  await click('Close')
  await click('Remove favorite')
  await page.getByText('Tap the heart').waitFor()
  pass('crop, cutout, unsaved prompt, private source, filter, laundry and missing pieces')
}
const dock = page.locator('#root > nav')
const viewport = (width,height) => page.setViewportSize({width,height})
async function layout(){
  // Static, offline reference. Only the original styles and four nav buttons, no scripts.
  const html=readFileSync('../Study OS/abin4ni.github.io/index.html','utf8')
  const ref=await browser.newPage({javaScriptEnabled:false})
  await ref.route('**/*',r=>r.abort())
  const styles=[...html.matchAll(/<style[^>]*>[\s\S]*?<\/style>/gi)].map(m=>m[0]).join('')
  const nav=html.match(/<nav class="bottom-nav"[^>]*>[\s\S]*?<\/nav>/)[0]
  await ref.setContent('<!doctype html><html data-theme="light"><head>'+styles+'</head><body>'+nav+'</body></html>')
  function measure(n){
    return [n,...n.querySelectorAll('button'),...n.querySelectorAll('svg')].flatMap(item=>{
      const {left,top,width,height}=item.getBoundingClientRect()
      return [left,top,width,height]
    })
  }
  await page.goto(base)
  await page.reload()
  if(await source.inputValue()!=='demo')await source.selectOption('demo')
  let max=0
  for(const [w,h] of [[320,568],[390,844],[430,932],[767,900],[768,900],[820,1180],[1180,820],[1440,900]]){
    await viewport(w,h)
    await ref.setViewportSize({width:w,height:h})
    assert.equal(await dock.isVisible(),w<=767)
    assert.equal(await page.locator('header nav').isVisible(),w>=768)
    if(w<=767){
      const a=await dock.evaluate(measure),b=await ref.locator('.bottom-nav').evaluate(measure)
      assert.equal(a.length,b.length)
      const diff=a.map((x,i)=>Math.abs(x-b[i]))
      console.log(w,'bounds',a.slice(0,8),'reference',b.slice(0,8),'max delta dock/buttons/icons',...[diff.slice(0,4),diff.slice(4,20),diff.slice(20)].map(d=>Math.max(...d)))
      max=Math.max(max,...diff)
    }
    for(const name of pages){
      await go(name)
      assert.ok(await root.evaluate(r=>r.scrollWidth<=r.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth))
      if([390,1440].includes(w)||w===820&&['Wardrobe','Collection'].includes(name)||w===1180&&['Journal','Today'].includes(name)){
        await shot(w+'-'+name)
      }
    }
    pass(w+'x'+h+' visibility and 4 page widths')
  }
  await ref.close()
  assert.ok(max<=1,'geometry deviation '+max)
  pass('original geometry within 1px')
}
async function gestures(){
  await viewport(390,844)
  await page.goto(base+'#/today')
  await page.reload()
  await at('Today')
  await page.evaluate(()=>{window.changes=0;addEventListener('hashchange',()=>window.changes++)})
  const tap = name=>dock.getByText(name).tap()
  const wait = ms=>page.waitForTimeout(ms)
  await tap('Journal')
  await at('Journal')
  assert.ok(await dock.evaluate(n=>n.style.getPropertyValue('--nav-drag-x')!==''))
  await tap('Wardrobe')
  await tap('Collection')
  await tap('Today')
  await at('Today')
  await wait(440)
  assert.equal(await page.evaluate(()=>window.changes),4)
  const y=800
  const cdp=await ctx.newCDPSession(page)
  const touch=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:points.map(([x,y],id)=>({x,y,id}))})
  const drag=async(x,y1,x2,y2)=>{
    await touch('Start',[x,y1])
    await touch('Move',[x2,y2])
    await touch('End')
    await wait(460)
  }
  await drag(63,y,243,y)
  await at('Collection')
  assert.equal(await page.evaluate(()=>window.changes),5)
  await drag(240,y,66,640)
  await drag(240,y,242,745)
  await touch('Start',[240,y])
  await touch('Move',[180,y])
  await touch('Start',[180,y],[285,y])
  await touch('End')
  await wait(480)
  assert.equal(await page.evaluate(()=>window.changes),5)
  pass('rapid taps, reverse, touch drag, outside, vertical, multi-touch and duplicate suppression')
  await page.mouse.click(64,y)
  await at('Today')
  const x=await dock.evaluate(n=>n.getBoundingClientRect().left+parseFloat(n.style.getPropertyValue('--nav-drag-x'))+42)
  assert.ok(Number.isFinite(x))
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(370,y,{steps:4})
  await page.mouse.up()
  await at('Journal')
  await wait(700)
  await page.mouse.move(325,y)
  await page.mouse.down()
  await page.mouse.move(160,y)
  await page.evaluate(()=>document.querySelector('button[aria-label="Menu"]').click())
  await page.getByRole('dialog').waitFor()
  await page.mouse.up()
  await wait(400)
  await at('Journal')
  if(await page.locator('dialog[open]').count())await click('Close')
  await page.emulateMedia({reducedMotion:'reduce'})
  await dock.getByRole('button',{name:'Wardrobe'}).press('Enter')
  await at('Wardrobe')
  assert.equal(await dock.evaluate(n=>n.style.getPropertyValue('--nav-drag-x')),'')
  await drag(152,y,64,y)
  await at('Today')
  await page.emulateMedia({reducedMotion:'no-preference'})
  pass('moving pill re-grab, pointer capture, dialog cancel, keyboard and reduced motion')
}
async function longList(){
  await viewport(390,844)
  await page.goto(base+'#/today')
  await page.reload()
  await at('Today')
  if(await source.inputValue()!=='demo')await source.selectOption('demo')
  const step=async slot=>{
    await page.locator('[data-part='+slot+']').click()
    const choices=page.locator('dialog button:has(img)')
    const current=await page.locator('[data-part='+slot+'] img').getAttribute('alt')
    const next=(await choices.allTextContents()).concat(current).sort()
    await click(next[(next.indexOf(current)+1)%next.length])
    await closed()
  }
  for(let i=0;i<5;i++){
    for(let j=0;j<3;j++){
      if(await button('Favorite outfit').getAttribute('aria-pressed')==='false'){
        await click('Favorite outfit')
        await page.locator('[aria-label="Favorite outfit"][aria-pressed=true]').waitFor()
      }
      await step('bottom')
    }
    await step('top')
  }
  await go('Collection')
  await shot('390-Saved')
  await root.evaluate(r=>r.scrollTop=r.scrollHeight)
  const last=button('Remove favorite').last()
  const rect=await last.boundingBox()
  assert.ok(rect.y+rect.height<(await dock.boundingBox()).y)
  const scroll=await root.evaluate(r=>r.scrollTop)
  assert.ok(scroll>0)
  await click('Add clothing')
  await click('Close')
  assert.equal(await root.evaluate(r=>r.scrollTop),scroll)
  await last.tap()
  pass('long list last action, scroll preservation')
}
async function cleanup(){
  const ts=(await import('typescript')).default
  const js=ts.transpileModule(readFileSync('src/components/pillMotion.ts','utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}
  }).outputText
  const blank=await browser.newPage()
  await blank.setContent('<nav><button aria-current="page">Today</button><button>Journal</button></nav>')
  const resources=await blank.evaluate(async code=>{
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    const {pillMotion}=await import(url)
    URL.revokeObjectURL(url)
    const nav=document.querySelector('nav')
    const active=new Set(), signals=new Set(), frames=new Set(), timers=new Set()
    for(const key of ['ResizeObserver','MutationObserver']){
      window[key]=class extends window[key]{
        observe(...args){active.add(this);super.observe(...args)}
        disconnect(){active.delete(this);super.disconnect()}
      }
    }
    const listen=EventTarget.prototype.addEventListener
    EventTarget.prototype.addEventListener=function(type,handler,opts){
      if(opts?.signal)signals.add(opts.signal)
      return listen.call(this,type,handler,opts)
    }
    for(const [start,stop,set] of [['requestAnimationFrame','cancelAnimationFrame',frames],['setTimeout','clearTimeout',timers]]){
      const schedule=window[start],cancel=window[stop]
      window[start]=(...args)=>{const id=schedule(...args);set.add(id);return id}
      window[stop]=id=>{set.delete(id);cancel(id)}
    }
    for(let i=0;i<3;i++){
      const dispose=pillMotion(nav)
      nav.firstChild.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse',button:0}))
      if(!frames.size||active.size!==3)throw Error('mount')
      dispose()
    }
    return [active.size,frames.size,timers.size,...[...signals].map(s=>s.aborted)]
  },js)
  await blank.close()
  assert.deepEqual(resources,[0,0,0,true,true,true])
  pass('3 mount/dispose cycles during gesture, observers, RAF, timers and abort signals')
}
async function retry(){
  await viewport(320,568)
  await page.goto(base+'#/collection')
  await at('Collection')
  await click('Add clothing')
  await page.getByLabel('Photo library').setInputFiles('public/demo/oxford.webp')
  await photo.waitFor()
  await page.getByLabel('Name',{exact:true}).fill('Quota test')
  await page.evaluate(()=>{
    const add=IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add=function(){
      IDBObjectStore.prototype.add=add
      throw new DOMException('Test quota','QuotaExceededError')
    }
  })
  await click('Add to wardrobe')
  await page.getByText('Storage is full',{exact:false}).waitFor()
  assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'Quota test')
  await shot('320-Retry')
  await click('Add to wardrobe')
  await closed()
  await at('Collection')
  await page.getByText('View piece').click()
  await at('Wardrobe')
  await button('Edit clothing').getByText('Quota test').waitFor()
  await click('Add clothing')
  await page.getByLabel('Photo library').setInputFiles('public/demo/polo.webp')
  await photo.waitFor()
  await click('Close')
  await click('Discard')
  await closed()
  await at('Wardrobe')
  pass('320px quota failure preserves draft, retry, navigation and discard')
}
const suites={routes,favorites,editor,layout,gestures,longList,cleanup,retry}
for(const key of process.argv.length>2 ? process.argv.slice(2) : Object.keys(suites)) {
  try {await suites[key]()}
  catch(e){console.error('FAIL',key,e.message,e.stack?.split('\n').find(l=>l.includes('.mjs:')));process.exitCode=1}
}
console.log('Chrome',browser.version(),'errors',errors)
if(errors.length)process.exitCode=1
await browser.close()
