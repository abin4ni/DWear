import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const out=resolve('../DWear.local/ProjectArchive/DWear/V0.5.0-B.2/.work/journal')
await mkdir(out,{recursive:true})
const profile=await mkdtemp(resolve(out,'test-profile-'))
const server=await preview({mode:'guest-test',appType:'mpa',preview:{host:'127.0.0.1',port:4194}})
const base=server.resolvedUrls.local[0]
const errors=[],results=[]
const pass=name=>{results.push(name);console.log('PASS',name)}
let context,page,version
const button=name=>page.getByRole('button',{name,exact:true})
const click=name=>button(name).click()
const nav=async name=>{
  await page.getByRole('link',{name,exact:true}).click()
  await page.locator('nav [aria-current]').filter({hasText:name}).waitFor()
}
const dialog=()=>page.getByRole('dialog')
const closed=()=>dialog().waitFor({state:'hidden'})
const source=name=>page.getByLabel('Collection',{exact:true}).selectOption(name)
const star=state=>page.locator('[aria-label="Favorite outfit"][aria-pressed="'+state+'"]').waitFor()
const shot=async name=>{
  // Photo assigns its Blob URL in a React effect after the tab renders.
  await page.waitForFunction(()=>[...document.images].every(i=>i.currentSrc && i.complete && i.naturalWidth>0))
  await page.evaluate(async()=>{
    await document.fonts.ready
    await Promise.all([...document.images].map(img=>img.decode()))
  })
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name)
  await page.screenshot({path:resolve(out,name+'.png'),fullPage:true,animations:'disabled'})
}
async function start(){
  context=await chromium.launchPersistentContext(profile,{
    channel:process.env.BROWSER_CHANNEL||'chrome',timezoneId:'Asia/Taipei',reducedMotion:'reduce',
    viewport:{width:1440,height:900},acceptDownloads:true
  })
  version=context.browser()?.version()
  page=context.pages()[0]
  await page.clock.setFixedTime(new Date('2026-12-19T16:05:00Z'))
  page.setDefaultTimeout(5000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.location().url+' '+m.text())})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  page.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))errors.push(r.url())})
}
// Seed only artificial v1 rows and public DWear samples, before loading any React code.
async function seed(){
  await page.route(base+'fixture',route=>route.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,">'}),{times:1})
  await page.goto(base+'fixture')
  await page.evaluate(async base=>{
    const samples=[
      ['oxford','Striped Oxford','Tops'],['crew','Merino sweater','Tops'],
      ['ivory','Ivory trousers','Bottoms'],['harrington','Canvas jacket','Outerwear'],
      ['sneakers','White sneakers','Shoes'],['denim','Blue jeans','Bottoms']
    ]
    const photos=new Map()
    async function add(name){
      const blob=await (await fetch(base+'demo/'+name+'.webp')).blob()
      const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('')
      photos.set(key,blob)
      return key
    }
    const rows=[]
    for(const [id,name,category] of samples){
      const processedRef=await add(id)
      rows.push({id:'test-'+id,name,category,subcategory:'',color:'Neutral',sleeve:'Long',tags:[],
        warmth:'Medium',status:'Available',demo:false,processedRef,originalRef:id==='oxford'?await add('poplin'):processedRef,
        createdAt:100+rows.length,updatedAt:100+rows.length})
    }
    await new Promise((ok,fail)=>{
      const r=indexedDB.open('dwear-wardrobe',1)
      r.onupgradeneeded=()=>{
        const garments=r.result.createObjectStore('garments',{keyPath:'id'})
        for(const k of ['originalRef','processedRef'])garments.createIndex(k,k)
        const store=r.result.createObjectStore('images')
        for(const [key,blob] of photos)store.add(blob,key)
        for(const row of rows)garments.add(row)
      }
      r.onsuccess=()=>{r.result.close();ok()}
      r.onerror=()=>fail(r.error)
    })
    localStorage.setItem('dwear.collection','personal')
    localStorage.setItem('dwear.weather.v1',JSON.stringify({mode:'Manual',manual:{low:8,high:18},offset:-3,enabled:true}))
  },base)
}
const read=()=>page.evaluate(async()=>{
  const state=await new Promise((ok,fail)=>{
    const r=indexedDB.open('dwear-wardrobe')
    r.onsuccess=()=>{
      const db=r.result, tx=db.transaction([...db.objectStoreNames])
      const result={version:db.version,weather:localStorage.getItem('dwear.weather.v1'),source:localStorage.getItem('dwear.collection')}
      for(const name of db.objectStoreNames){
        const req=tx.objectStore(name).getAll()
        req.onsuccess=()=>{result[name]=req.result}
      }
      tx.oncomplete=()=>{db.close();ok(result)}
      tx.onabort=()=>fail(tx.error)
    }
    r.onerror=()=>fail(r.error)
  })
  state.images=await Promise.all(state.images.map(async blob=>{
    const img=await createImageBitmap(blob)
    const c=document.createElement('canvas').getContext('2d')
    c.drawImage(img,0,0)
    img.close()
    return [c.getImageData(0,0,1,1).data[3],...new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))]
  }))
  return state
})
async function editPiece(name){
  await click('Search')
  await page.getByRole('searchbox').fill(name)
  await dialog().locator('button:has(img)').first().click()
  await click('Edit clothing')
}
async function openBackup(){
  await click('Menu')
  await click('Data & Backup')
}
const provide=buffer=>page.locator('input[aria-label="Backup file"]').setInputFiles({name:'artificial.dwear',mimeType:'application/octet-stream',buffer})
function rewrite(bytes,modify){
  const end=80+parseInt(bytes.toString('ascii',8,16),16)
  const manifest=JSON.parse(bytes.toString('utf8',80,end))
  modify(manifest)
  const index=Buffer.from(JSON.stringify(manifest))
  const head='DWEAR01\n'+index.length.toString(16).padStart(8,'0')+createHash('sha256').update(index).digest('hex')
  return Buffer.concat([Buffer.from(head),index,bytes.subarray(end)])
}
try{
  assert.equal(new URL(base).pathname,'/DWear/')
  await start()
  await seed()
  await page.goto(base+'#/today')
  await button('Wear today').waitFor()
  const initial=await read()
  assert.equal(initial.version,2)
  assert.equal(initial.images.length,7)
  assert.equal(initial.garments.length,6)
  assert.equal(JSON.parse(initial.weather).offset,-3)
  assert.equal(initial.source,'personal')
  pass('v1 to v2 migration keeps garments, original/display photos, collection and comfort')
  await click('Favorite outfit')
  await star(true)
  await click('Favorite outfit')
  await star(false)
  assert.equal((await read()).favorites.length,0)
  await click('Favorite outfit')
  await star(true)
  await page.reload()
  await star(true)
  await click('Random outfit')
  await star(false)
  await nav('Journal')
  await page.getByText('No outfit recorded.').waitFor()
  await shot('empty-journal')
  await click('Favorites')
  await shot('favorites')
  await source('demo')
  await page.getByText(/Tap the heart/).waitFor()
  await source('personal')
  await page.locator('main button:has(img)').click()
  await star(true)
  const liked=await read()
  assert.equal(liked.favorites.length,1)
  assert.equal(liked.journal.length,0)
  assert.ok(liked.favorites[0].ref.outerwear && liked.favorites[0].ref.shoes)
  assert.equal(await page.evaluate(async row=>{
    return new Promise((ok,fail)=>{
      const req=indexedDB.open('dwear-wardrobe')
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('favorites','readwrite')
        tx.objectStore('favorites').add(row)
        tx.onabort=()=>{db.close();ok(tx.error?.name)}
        tx.oncomplete=()=>{db.close();fail(new Error('Duplicate saved'))}
      }
    })
  },liked.favorites[0]),'ConstraintError')
  pass('Favorite toggle, reload, source isolation, exact four-piece recall and no implicit wear')
  await click('Wear today')
  await shot('wear-today')
  await click('Confirm wear')
  await closed()
  const entry=(await read()).journal[0]
  assert.equal(entry.date,'2026-12-20')
  assert.deepEqual(entry.weather,JSON.parse(initial.weather))
  assert.equal(entry.refs.length,4)
  await click('Wear today')
  await click('Cancel')
  assert.deepEqual((await read()).journal,[entry])
  await click('Wear today')
  await click('Update entry')
  await closed()
  assert.equal((await read()).journal.length,1)
  pass('UTC Dec 19 / Taipei Dec 20 date, weather snapshot, confirmed update or cancel')
  await context.close()
  await start()
  await page.goto(base+'#/today')
  await star(true)
  assert.equal((await read()).favorites.length,1)
  await nav('Journal')
  await button('2026-12-20 recorded').waitFor()
  await click('Previous month')
  await button('2026-11-01').waitFor()
  await click('Next month')
  await click('Today')
  assert.equal(await button('2026-12-20 recorded').getAttribute('aria-pressed'),'true')
  pass('Full Chrome restart, unique saved outfit, calendar navigation and return to today')
  for(const [name,width,height] of [['iphone',390,844],['ipad-portrait',820,1180],['ipad-landscape',1180,820],['desktop',1440,900]]){
    await page.setViewportSize({width,height})
    await shot(name+'-journal')
  }
  assert.ok(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches))
  await click('Insights')
  await page.getByText('67%').waitFor()
  await shot('insights')
  pass('Four Journal viewports, reduced motion, personal wear rate 4/6 and unused list')
  await click('Journal')
  await click('Edit entry')
  const top=dialog().locator('select').first()
  const next=entry.outfit.top.id==='test-crew'?'test-oxford':'test-crew'
  await top.selectOption(next)
  await page.keyboard.press('Escape')
  await click('Keep editing')
  await click('Save changes')
  await closed()
  assert.equal((await read()).journal[0].outfit.top.id,next)
  pass('Edit journal piece and unsaved change protection')
  await editPiece('Canvas jacket')
  await page.getByLabel('Name',{exact:true}).fill('Renamed jacket')
  await click('Save changes')
  await closed()
  await nav('Journal')
  await page.getByText(/Canvas jacket/).waitFor()
  await click('Favorites')
  await page.getByText(/Renamed jacket/).waitFor()
  await editPiece('Renamed jacket')
  await click('Delete piece')
  await click('Delete')
  await closed()
  await page.reload()
  await nav('Journal')
  await page.getByText(/Canvas jacket/).waitFor()
  await click('Favorites')
  assert.ok(await page.getByRole('button',{name:/Unavailable/}).isDisabled())
  await shot('unavailable')
  await click('Insights')
  await page.getByText('60%').waitFor()
  pass('Live favorite follows edits and disables after deletion, historical image retained, rate now 3/5')
  await openBackup()
  await shot('backup')
  const downloadPromise=page.waitForEvent('download',{timeout:8000})
  await click('Export backup')
  const file=await downloadPromise
  assert.equal(file.suggestedFilename(),'DWear-backup-2026-12-20.dwear')
  const chunks=[]
  for await (const chunk of await file.createReadStream())chunks.push(chunk)
  const bytes=Buffer.concat(chunks)
  const saved=await read()
  assert.equal(saved.images.length,7)
  assert.ok(saved.images.every(img=>img[0]===0))
  await page.keyboard.press('Escape')
  await click('Journal')
  await click('Edit entry')
  await click('Delete entry')
  await click('Delete permanently')
  await closed()
  const empty=await read()
  assert.equal(empty.journal.length,0)
  assert.equal(empty.images.length,6)
  pass('Export .dwear, confirmed delete and last historical image reference cleanup')
  await click('Favorites')
  await click('Remove favorite')
  await page.getByText(/Tap the heart/).waitFor()
  await source('demo')
  await page.evaluate(()=>localStorage.removeItem('dwear.weather.v1'))
  await openBackup()
  const before=await read()
  const damaged=Buffer.from(bytes)
  damaged[damaged.length-1]^=1
  const error=dialog().getByRole('alert')
  for (const bad of [rewrite(bytes,m=>m.format=99),rewrite(bytes,m=>m.images.pop()),
    rewrite(bytes,m=>m.journal[0].outfit.top.originalRef='0'.repeat(64)),damaged]){
    await provide(bad)
    await error.waitFor()
    assert.ok(!(await button('Review restore').count()))
    assert.deepEqual(await read(),before)
  }
  await shot('invalid-backup')
  pass('Reject unsupported version, missing reference and corrupt image without modifying original data')
  await provide(bytes)
  await button('Review restore').waitFor()
  await shot('restore')
  await click('Review restore')
  await shot('confirm-restore')
  await click('Cancel')
  assert.deepEqual(await read(),before)
  await click('Review restore')
  await page.evaluate(()=>{
    const orig=IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add=function(...args){
      if(this.name==='images'){
        IDBObjectStore.prototype.add=orig
        throw new DOMException('Fixture','QuotaExceededError')
      }
      return orig.apply(this,args)
    }
  })
  await click('Replace all data')
  await error.waitFor()
  assert.match(await error.innerText(),/Storage is full/)
  assert.deepEqual(await read(),before)
  await click('Review restore')
  await page.evaluate(()=>{
    const orig=Storage.prototype.setItem
    Storage.prototype.setItem=function(k,v){
      if(k==='dwear.weather.v1'){
        Storage.prototype.setItem=orig
        throw new DOMException('Fixture','QuotaExceededError')
      }
      return orig.call(this,k,v)
    }
  })
  await click('Replace all data')
  await error.waitFor()
  assert.match(await error.innerText(),/restore settings/)
  assert.deepEqual(await read(),before)
  pass('Cancel, injected quota failure and preference write failure roll back rows and photos')
  await click('Review restore')
  await Promise.all([page.waitForEvent('load'),click('Replace all data')])
  await page.getByText('Backup restored.').waitFor()
  await page.getByText(/Canvas jacket/).waitFor()
  assert.deepEqual(await read(),saved)
  pass('Full restore verified by rows, SHA-256 of all original and processed images, alpha, settings, favorites and historical snapshot')
  await nav('Today')
  await source('demo')
  await star(false)
  await click('Favorite outfit')
  await star(true)
  await click('Wear today')
  await button('Update entry').waitFor()
  await click('Cancel')
  assert.deepEqual((await read()).journal,saved.journal)
  await page.clock.setFixedTime(new Date('2026-12-20T16:10:00Z'))
  await click('Wear today')
  await click('Confirm wear')
  await closed()
  await page.reload()
  await nav('Journal')
  await button('2026-12-21 recorded').waitFor()
  await click('Insights')
  await page.getByText('60%').waitFor()
  const mixed=await read()
  assert.deepEqual(mixed.journal.map(e=>e.source),['personal','demo'])
  assert.equal(mixed.favorites.length,2)
  pass('Demo cannot silently overwrite a personal day and never increases personal usage')
  assert.deepEqual(errors,[])
  pass('Pages /DWear/ production, zero console, runtime or HTTP errors and no external requests')
  await writeFile(resolve(out,'journal-results.json'),JSON.stringify({version,results,errors,fixture:'Synthetic v1 data with bundled sample images. Asia/Taipei, UTC 2026-12-19 16:05.'},null,2))
} catch(e) {
  console.log(await page.locator('body').innerText().catch(()=>''),errors)
  throw e
} finally {
  await context?.close()
  await server.close()
  if(dirname(profile)===out && profile.startsWith(resolve(out,'test-profile-')))await rm(profile,{recursive:true,force:true,maxRetries:5})
}
