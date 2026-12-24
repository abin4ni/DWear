import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const out = resolve('../DWear.local/ProjectArchive/DWear/V0.5.0-C.3/.work/personal')
await mkdir(out, {recursive:true})
const profile = await mkdtemp(resolve(out, 'test-profile-'))
const server = await preview({mode:'guest-test', appType:'mpa', preview:{host:'127.0.0.1', port:4174} })
const base = server.resolvedUrls.local[0]
const errors = [], results = []
function pass(test) { results.push(test); console.log('PASS', test) }
let context, page, version
async function start(touch = false) {
  context = await chromium.launchPersistentContext(profile, {
    channel: process.env.BROWSER_CHANNEL || 'chrome', hasTouch: touch, isMobile: touch,
    viewport: touch ? {width:390,height:844} : {width:1440,height:900}
  })
  version = context.browser()?.version()
  page = context.pages()[0] || await context.newPage()
  page.setDefaultTimeout(6000)
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', err => errors.push(err.message))
  context.on('request', r => {
    if (!r.url().startsWith(base) && !r.url().startsWith('blob:')) errors.push('External request ' + r.url())
    if (r.method() !== 'GET') errors.push('Unexpected ' + r.method())
  })
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  await page.addInitScript(() => {
    const create = URL.createObjectURL, revoke = URL.revokeObjectURL
    window.activeUrls = new Set()
    URL.createObjectURL = blob => {
      const url = create(blob)
      window.activeUrls.add(url)
      return url
    }
    URL.revokeObjectURL = url => { window.activeUrls.delete(url); revoke(url) }
  })
  await page.goto(base)
  await page.locator('h1').waitFor()
}
const role = (role,name) => page.getByRole(role,{name,exact:true})
const button = name => role('button',name)
const click = name => button(name).click()
const field = name => ['Status','Category','Warmth','Sleeve length','Collection'].includes(name)
  ? role('combobox',name) : page.getByLabel(name,{exact:true})
const nav = async name => {
  await page.locator('nav:visible').getByText(name, { exact: true }).click()
  await page.locator('[data-page="' + name + '"]').waitFor()
}
const collection = name => field('Collection').selectOption(name)
const ensurePersonal = async () => {
  if (await field('Collection').inputValue() !== 'personal') await collection('personal')
}
const dialog = () => page.getByRole('dialog')
const selected = name => page.locator('[data-track] button[aria-pressed=true]').and(button(name)).waitFor()
const photo = () => role('img','Processed photo')
const next = async () => {
  await photo().waitFor()
  if (await button('Continue to details').isVisible()) await click('Continue to details')
  else if (await button('Make it yours').isVisible()) await click('Make it yours')
  await field('Name').waitFor()
}
const save = async (name, category, status='Available') => {
  await field('Name').fill(name)
  await field('Category').selectOption(category)
  if (status !== 'Available' && !(await field('Status').isVisible())) await click('More details')
  if (await field('Status').isVisible()) await field('Status').selectOption(status)
  await click('Add to wardrobe')
  await selected(name)
}
async function add(id,name,category,status) {
  await click('Add clothing')
  await field('Photo library').setInputFiles('public/demo/' + id + '.webp')
  await next()
  await save(name,category,status)
}
async function shot(name) {
  await page.waitForTimeout(580)
  await page.evaluate(async () => {
    await Promise.all([...document.images].filter(i => i.src && i.getBoundingClientRect().width).map(i=>i.decode()))
    if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) throw Error('Page overflow')
    const modal = document.querySelector('dialog[open]')
    if (modal && modal.scrollWidth > modal.clientWidth + 1) throw Error('Modal overflow')
  })
  await page.screenshot({path:resolve(out,name+'.png')})
}
async function dbState() {
  return page.evaluate(async () => {
    const db = await new Promise((ok,fail) => {
      const req = indexedDB.open('dwear-wardrobe')
      req.onsuccess = () => ok(req.result)
      req.onerror = () => fail(req.error)
    })
    const tx = db.transaction(['garments','images'])
    const request = req => new Promise((ok,fail) => {
      req.onsuccess = () => ok(req.result)
      req.onerror = () => fail(req.error)
    })
    const [rows,keys] = await Promise.all([request(tx.objectStore('garments').getAll()),request(tx.objectStore('images').getAllKeys())])
    db.close()
    return {rows,keys,version:db.version}
  })
}
const inspect = async loc => loc.evaluate(async img => {
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img,0,0)
  return [canvas.width,canvas.height,ctx.getImageData(0,0,1,1).data[3],ctx.getImageData(canvas.width/2,canvas.height/2,1,1).data[3]]
})
async function search(name) {
  await click('Search')
  await page.getByRole('searchbox').fill(name)
  await dialog().locator('button:has(img)').first().click()
}
async function inject(method) {
  await page.evaluate(method => {
    const prototype = IDBObjectStore.prototype
    const original = prototype[method]
    prototype[method] = function(...args) {
      prototype[method] = original
      if (method === 'add') throw new DOMException('Test quota','QuotaExceededError')
      // Abort a valid pending write, without invoking delete on an inactive transaction.
      const request = original.apply(this,args)
      request.addEventListener('success', () => this.transaction.abort(), {once:true})
      return request
    }
  },method)
}
async function readLook() {
  const gallery = page.locator('[aria-label="Current outfit"]')
  await page.locator('[aria-label="Current outfit"][aria-busy=false]').waitFor()
  const images = gallery.locator('[data-part]:not([data-change=in]) img')
  await page.waitForFunction(() => [...document.querySelectorAll('[aria-label="Current outfit"] [data-part]:not([data-change=in]) img')].every(i=>i.src.startsWith('blob:')))
  return images.evaluateAll(list => list.map(i => i.alt))
}
async function deleteCurrent() {
  await click('Edit clothing')
  await click('Delete piece')
  await click('Delete')
  await dialog().waitFor({ state:'hidden' })
}
async function touchDrag(x, y, dx, dy) {
  const session = await context.newCDPSession(page)
  try {
    for (const [type, progress] of [['touchStart',0],['touchMove',.25],['touchMove',.6],['touchMove',1],['touchEnd',1]]) {
      if (type === 'touchEnd') await page.waitForTimeout(95)
      const touchPoints = type === 'touchEnd' ? [] : [{ x:x+dx*progress, y:y+dy*progress }]
      await session.send('Input.dispatchTouchEvent',{type,touchPoints})
    }
  } finally { await session.detach() }
}
try {
  await start()
  assert.equal(new URL(base).pathname,'/DWear/')
  await collection('personal')
  await page.getByText('Ready for a look?').waitFor()
  assert.equal(await page.locator('main img').count(),0)
  await nav('Wardrobe')
  await button('Add your first piece').waitFor()
  await shot('empty')
  pass('Empty personal collection and insufficient pieces never use demo outfits')

  await click('Add clothing')
  await field('Photo library').setInputFiles({name:'invalid.heic',mimeType:'image/heic',buffer:Buffer.from('00000018667479706865696300000000','hex')})
  await page.getByText(/cannot decode this HEIC/).waitFor()
  await field('Photo library').setInputFiles('public/demo/oxford.webp')
  await photo().waitFor()
  assert.equal((await inspect(photo()))[2],0)
  await page.getByLabel('Remove background').click()
  await page.getByText(/Could not isolate/).waitFor()
  await photo().waitFor()
  await shot('fallback')
  await click('Open Studio Edit')
  await click('Use original')
  await photo().waitFor()
  await page.keyboard.press('Escape')
  await click('Cancel')
  await click('Close')
  await click('Discard')
  assert.equal((await dbState()).rows.length,0)
  pass('HEIC failure, WebP alpha, background fallback, Escape, cancel and discard')

  // Build test photographs from the public samples without touching personal files.
  async function drop(mime, id) {
    await page.evaluate(async ({mime,id}) => {
      const img = new Image()
      img.src = new URL('demo/'+id+'.webp',document.baseURI).href
      await img.decode()
      const canvas=document.createElement('canvas')
      canvas.width=1600; canvas.height=1400
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='#ece8e0'; ctx.fillRect(0,0,1600,1400)
      ctx.drawImage(img,200,100,1200,1200)
      const data = new DataTransfer()
      const blob = await new Promise(ok => canvas.toBlob(ok,mime,.94))
      data.items.add(new File([blob],mime === 'image/png' ? 'top.png' : 'top.jpg',{type:mime}))
      document.querySelector('input[type=file]').parentElement.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:data}))
    },{mime,id})
    await photo().waitFor()
  }
  await click('Add clothing')
  await drop('image/jpeg','polo')
  assert.deepEqual(await inspect(photo()),[1280,1120,255,255])
  await page.evaluate(() => {
    const original = window.Worker
    window.Worker = function() {
      window.Worker = original
      throw new DOMException('Test blocked worker','SecurityError')
    }
  })
  await field('Remove background').click()
  await page.getByText(/Could not isolate/).waitFor()
  await photo().waitFor()
  assert.deepEqual(await inspect(photo()),[1280,1120,255,255])
  pass('Worker startup failure restores the unmodified image')
  await click('Open Studio Edit')
  await click('Original')
  await shot('original')
  assert.equal((await inspect(role('img','Original photo')))[0],1600)
  await click('Crop')
  await button('Crop left top').press('Shift+ArrowRight')
  await shot('crop')
  await click('Apply crop')
  await page.waitForFunction(()=>document.querySelector('img[alt="Processed photo"]')?.naturalWidth===1216)
  await shot('before-cutout')
  await field('Remove background').check()
  await page.waitForTimeout(350)
  await photo().waitFor()
  assert.deepEqual(await inspect(photo()),[1216,1120,0,255])
  await shot('cutout')
  await next()
  await field('Name').fill('Cocoa knit')
  await field('Tags').fill('travel, 週末')
  await field('Color').fill('Brown')
  await field('Subcategory').fill('Polo')
  await field('Warmth').selectOption('Heavy')
  await field('Sleeve length').selectOption('Long')
  await shot('details')
  await inject('add')
  await click('Add to wardrobe')
  await page.getByText(/Storage is full/).waitFor()
  assert.equal((await dbState()).keys.length,0)
  await click('Add to wardrobe')
  await selected('Cocoa knit')
  const first=await dbState()
  assert.equal(first.version,2)
  assert.equal(first.keys.length,2)
  assert.equal(first.rows[0].demo,false)
  assert.deepEqual(first.rows[0].tags,['travel','週末'])
  assert.equal(first.rows[0].warmth,'Heavy')
  pass('JPEG drop, 1280px resize, manual crop, alpha cutout, quota rollback and retry')
  await page.reload()
  await ensurePersonal()
  await selected('Cocoa knit')
  await nav('Today')
  await page.getByText('Ready for a look?').waitFor()
  await nav('Wardrobe')
  await context.close()
  await start()
  await nav('Wardrobe')
  await ensurePersonal()
  await selected('Cocoa knit')
  assert.deepEqual((await dbState()).rows,first.rows)
  assert.deepEqual(await inspect(page.locator('[data-track] [aria-pressed=true] img')),[1216,1120,0,255])
  pass('Reload and full Chrome restart with identical IndexedDB metadata and image pixels')

  await click('Edit clothing')
  await field('Name').fill('Espresso polo')
  await shot('edit')
  await field('Category').selectOption('Outerwear')
  await field('Tags').fill('weekend, cafe')
  await page.mouse.click(5,5)
  await click('Cancel')
  await click('Save changes')
  await selected('Espresso polo')
  const edited = await dbState()
  assert.equal(edited.rows[0].createdAt,first.rows[0].createdAt)
  assert.ok(edited.rows[0].updatedAt>first.rows[0].updatedAt)
  assert.deepEqual(edited.keys,first.keys)
  await click('Tops')
  await page.getByText('No matching pieces').waitFor()
  await click('Outerwear')
  await selected('Espresso polo')
  await search('cafe')
  await selected('Espresso polo')
  await click('Edit clothing')
  await field('Category').selectOption('Tops')
  await click('Save changes')
  await dialog().waitFor({state:'hidden'})
  pass('Backdrop confirmation, metadata-only edit, category and tag search')

  await add('charcoal','Black trousers','Bottoms')
  await nav('Today')
  assert.deepEqual(await readLook(),['Espresso polo','Black trousers'])
  await click('Random outfit')
  assert.deepEqual(await readLook(),['Espresso polo','Black trousers'])
  await shot('single-look')
  await nav('Wardrobe')
  pass('Random supports one available outfit')

  await click('Add clothing')
  await drop('image/png','crew')
  await field('Remove background').check()
  await page.waitForTimeout(350)
  await next()
  await save('Merino','Tops')
  await add('ivory','Ivory pants','Bottoms')
  await add('denim','Washed jeans','Bottoms','Laundry')
  await add('poplin','Laundry shirt','Tops','Laundry')
  await nav('Today')
  await click('Random outfit')
  const bare = await readLook()
  assert.equal(bare.length,2)
  await nav('Wardrobe')
  await add('sneakers','Court shoes','Shoes')
  await nav('Today')
  await click('Random outfit')
  const withShoes = await readLook()
  assert.equal(withShoes.length,3)
  assert.equal(withShoes[2],'Court shoes')
  await nav('Wardrobe')
  await add('chore','Field jacket','Outerwear')
  await add('oxford','Stripe shirt','Tops')
  await click('Shoes')
  await selected('Court shoes')
  await click('All')
  await nav('Today')
  await page.getByRole('button', { name: 'Explore more looks' }).click()
  await page.getByRole('button', { name: 'Explore more looks' }).click()
  await click('Lock top')
  const before = await readLook()
  for (let n=0;n<6;n++) {
    await click('Random outfit')
    const look = await readLook()
    assert.equal(look[0],before[0])
    assert.ok(['Black trousers','Ivory pants'].includes(look[1]))
    assert.equal(look[2],'Court shoes')
    assert.ok(!look.includes('Laundry shirt'))
  }
  await click('Lock top')
  for (let n=0;n<5;n++) {
    await click('Random outfit')
    const look=await readLook()
    assert.ok(['Espresso polo','Merino','Stripe shirt'].includes(look[0]))
    assert.ok(['Black trousers','Ivory pants'].includes(look[1]))
  }
  assert.equal(await page.locator('main img[src*="/demo/"]').count(),0)
  await click('Favorite outfit')
  await search('court')
  await selected('Court shoes')
  await click('Edit clothing')
  await click('Delete piece')
  await click('Cancel')
  await inject('delete')
  await click('Delete piece')
  await click('Delete')
  await page.getByRole('alert').waitFor()
  assert.ok((await dbState()).rows.some(r=>r.category==='Shoes'))
  await click('Delete piece')
  await click('Delete')
  await dialog().waitFor({state:'hidden'})
  await nav('Collection')
  await page.getByText('Unavailable').waitFor()
  await nav('Today')
  await page.getByText('A piece is no longer available').waitFor()
  await click('Rebuild with available pieces')
  assert.equal((await readLook()).length,2)
  pass('PNG, shoes optional, Explore, personal Random, lock, Laundry, delete failure/retry and unavailable favorite')

  await nav('Wardrobe')
  const current=await dbState()
  await add('oxford','Twin shirt','Tops')
  const shared=await dbState()
  assert.deepEqual(shared.keys,current.keys)
  await deleteCurrent()
  assert.deepEqual((await dbState()).keys,shared.keys)
  await search('stripe')
  await selected('Stripe shirt')
  await deleteCurrent()
  assert.ok((await dbState()).keys.length < shared.keys.length)
  await collection('demo')
  await selected('Relaxed Chinos')
  await page.waitForFunction(()=>window.activeUrls.size===0)
  await collection('personal')
  pass('Identical blob reuse, orphan cleanup, source isolation and object URL revocation')

  // Simulate an unavailable database during the next cold start.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('read-failure')) {
      sessionStorage.setItem('read-failure','1')
      const open = indexedDB.open.bind(indexedDB)
      indexedDB.open = () => { indexedDB.open = open; throw new DOMException('Blocked','SecurityError') }
    }
  })
  await page.reload()
  await click('Retry')
  await ensurePersonal()
  await button('Edit clothing').waitFor()
  pass('Blocked storage read and recovery')
  await add('sneakers','White trainers','Shoes')
  await add('oxford','Oxford blue','Tops')
  await add('harrington','Canvas jacket','Outerwear')
  await context.close()
  await start(true)
  for (const [name,width,height] of [['iphone',390,844],['ipad-portrait',820,1180],['ipad-landscape',1180,820],['desktop',1440,900]]) {
    if (name === 'desktop') {
      await context.close()
      await start()
    }
    await page.setViewportSize({width,height})
    await nav('Wardrobe')
    await ensurePersonal()
    await selected('Canvas jacket')
    await shot(name+'-wardrobe')
    if (name === 'iphone') {
      const box = await page.locator('[data-track]').boundingBox()
      await touchDrag(box.x + box.width * .65, box.y + box.height * .45, -160, 0)
      await selected('Oxford blue')
      await click('Previous piece')
      await selected('Canvas jacket')
    }
    await click('Add clothing')
    assert.equal(await field('Camera photo').getAttribute('capture'),'environment')
    assert.equal(await button('Take photo').isVisible(),name !== 'desktop')
    await shot(name+'-add')
    await field('Photo library').setInputFiles('public/demo/chore.webp')
    if (name === 'iphone') {
      await photo().waitFor()
      const [w,h] = await inspect(photo())
      await click('Open Studio Edit')
      await click('Crop')
      await role('img','Photo to crop').evaluate(img => img.decode())
      await button('Crop left top').tap({trial:true})
      const point = await button('Crop left top').boundingBox()
      await touchDrag(point.x+point.width/2,point.y+point.height/2,24,22)
      await shot('iphone-crop')
      await click('Apply crop')
      await page.waitForFunction(([w,h]) => {
        const image = document.querySelector('img[alt="Processed photo"]')
        return image?.naturalWidth > 0 && image.naturalWidth < w && image.naturalHeight < h
      },[w,h])
      pass('Personal wardrobe touch swipe and two-axis touch crop')
    }
    await next()
    await shot(name+'-details')
    await click('Close')
    await click('Discard')
    await nav('Today')
    await shot(name+'-today')
    pass(name+' responsive layouts, upload and details')
  }
  await click('Weather styling')
  await click('Manual')
  await role('slider','Minimum temperature').press('Home')
  await click('Runs cold')
  await role('checkbox','Style outfits for the weather').check()
  await click('Apply')
  await page.getByText(/An extra layer|Cooler hours/).waitFor()
  await click('Random outfit')
  const weatherLook=await readLook()
  assert.ok(!weatherLook.includes('Laundry shirt') && !weatherLook.includes('Washed jeans'))
  assert.equal(await page.locator('main img[src*="/demo/"]').count(),0)
  await shot('weather-personal')
  const wardrobeBeforeRestart=await dbState()
  await context.close()
  await start()
  await ensurePersonal()
  assert.deepEqual(await readLook(),weatherLook)
  assert.deepEqual(await dbState(),wardrobeBeforeRestart)
  await click('Weather styling')
  assert.equal(await button('Runs cold').getAttribute('aria-pressed'),'true')
  assert.equal(await role('slider','Minimum temperature').inputValue(),'-10')
  await click('Cancel')
  pass('Personal smart styling, preferences and same-day outfit after full Chrome restart with unchanged IndexedDB')
  await page.emulateMedia({reducedMotion:'reduce'})
  await nav('Wardrobe')
  await selected('Canvas jacket')
  assert.equal(await page.locator('[data-track] [aria-pressed=true]').evaluate(el=>getComputedStyle(el).transitionDuration),'0s')
  assert.deepEqual(errors,[])
  pass('Reduced motion, zero console/page/HTTP errors, no external photo requests')
} catch (error) {
  await page?.screenshot({path:resolve(out,'diagnostic.png')}).catch(()=>{})
  throw error
} finally {
  await writeFile(resolve(out,'personal-results.json'),JSON.stringify({version,base,results,errors},null,2))
  await context?.close()
  await server.close()
  if (dirname(profile) === out && profile.startsWith(resolve(out,'test-profile-'))) await rm(profile,{recursive:true,force:true,maxRetries:4})
}
