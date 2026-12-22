import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {assets,base,install} from './sync-browser.mjs'
import {mockCloud} from './sync-mock.mjs'

const vite=await createServer({server:{middlewareMode:true,watch:null,hmr:false},optimizeDeps:{noDiscovery:true,include:[]}})
try{
  const {makePool,demoPieces,resolveLook}=await vite.ssrLoadModule('/src/data/wardrobe.ts')
  const {recommend}=await vite.ssrLoadModule('/src/data/styling.ts')
  const [coat,,top,pants]=demoPieces.map(p=>({...p,demo:false}))
  const cold={low:5,high:10},warm={low:25,high:30}
  assert.equal(recommend(makePool([coat,pants]),cold),undefined)
  assert.equal(recommend(makePool([top,coat])),undefined)
  assert.equal(resolveLook(makePool([coat,pants]),{top:coat.id,bottom:pants.id}).top,coat)
  console.log('PASS Missing top or bottom, jacket cannot replace top, legacy recall')
  for(const bottom of [pants,{...pants,id:'skirt',subcategory:'Skirt'}]){
    const pool=makePool([top,bottom])
    for(const climate of [undefined,cold,warm]){
      const look=recommend(pool,climate,recommend(pool,climate),[],[],true)
      assert.equal(look.top,top)
      assert.equal(look.bottom,bottom)
      assert.equal(look.outerwear,undefined)
    }
    const layered=makePool([top,bottom,coat])
    assert.equal(recommend(layered,cold).outerwear,coat)
    assert.equal(recommend(layered,warm).outerwear,undefined)
    console.log('PASS Regular and smart random, optional layering:',bottom.id)
  }
}finally{await vite.close()}

const files=await assets(true), cloud=mockCloud(),owner=randomUUID()
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
async function open(){
  const ctx=await browser.newContext({viewport:{width:1440,height:900}})
  await install(ctx,files,{owner,expires:Date.now()+600000,run:randomUUID(),label:'Sample'},cloud.route(owner))
  const p=await ctx.newPage()
  p.setDefaultTimeout(6000)
  p.on('pageerror',e=>errors.push(e.name))
  p.on('console',m=>{if(m.type()==='error')errors.push('console')})
  await p.goto(base+'#/wardrobe')
  await synced(p)
  return p
}
const synced=p=>p.waitForFunction(()=>window.probe?.status().phase==='All changes synced')
try{
  const p=await open()
  const click=name=>p.getByRole('button',{name,exact:true}).click()
  const add=async(category,name,file)=>p.evaluate(async({category,name,file})=>{
    const {library,defaults}=window.probe
    const blob=await (await fetch('/DWear/demo/'+file+'.webp')).blob()
    await library.createPiece({...defaults(category),name,subcategory:name},{original:blob,processed:blob})
  },{category,name,file})
  await p.getByLabel('Collection',{exact:true}).selectOption('personal')
  await add('Tops','Shirt','oxford')
  await synced(p)
  await p.reload()
  await p.goto(base+'#/today')
  await p.getByText('Random needs an available bottom.').waitFor()
  await add('Bottoms','Skirt','ivory')
  await synced(p)
  await p.reload()
  await click('Random outfit')
  const look=()=>p.locator('[data-part]:not([data-change=in]) img').evaluateAll(list=>list.map(i=>i.alt))
  await p.getByText(/No other look matches/).waitFor()
  assert.equal(await p.locator('[data-change]').count(),0)
  assert.deepEqual(await look(),['Shirt','Skirt'])
  console.log('PASS Today single pair, exactly two images')
  await click('Favorite outfit')
  await p.locator('[aria-label="Favorite outfit"][aria-pressed=true]').waitFor()
  await click('Wear today')
  await click('Confirm wear')
  await p.getByRole('dialog').waitFor({state:'hidden'})
  await synced(p)
  const peer=await open()
  assert.deepEqual(await peer.evaluate(async()=>{
    const {favorites,journal}=await window.probe.library.loadLibrary()
    return [favorites.length,journal.length,favorites[0].ref.top===journal[0].outfit.top.id,
      favorites[0].ref.bottom===journal[0].outfit.bottom.id,!favorites[0].ref.outerwear,!journal[0].outfit.outerwear,journal[0].refs.length]
  }),[1,1,true,true,true,true,2])
  console.log('PASS Two-piece Favorite and Journal round trip through mock cloud')
  await add('Bottoms','Trousers','denim')
  await synced(p)
  await p.reload()
  await click('Lock top')
  const before=await look()
  await click('Random outfit')
  await p.locator('[aria-label="Current outfit"][aria-busy=false]').waitFor()
  const after=await look()
  assert.equal(before[0],after[0])
  assert.notEqual(before[1],after[1])
  await click('Lock bottom')
  await click('Random outfit')
  await p.getByText(/No other look matches/).waitFor()
  assert.deepEqual(await look(),after)
  assert.deepEqual([...errors,...cloud.faults],[])
  console.log('PASS Locked top retained, unlocked bottom changes, both locks prevent shuffle, no errors')
}finally{await browser.close()}
