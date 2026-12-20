// Opt-in ONLY. Uses HTTPS Data/Storage APIs with ordinary identities, never SQL.
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { randomBytes, randomUUID } from 'node:crypto'
import { png, sha, testStorage } from './cloud-storage.mjs'

// The interactive launcher sends one JSON object via stdin. Never fall back
// to inherited credentials if that input is missing or malformed.
async function readConfig(){
  if(process.env.DWEAR_TEST_STDIN!=='1')return process.env
  try{
    let raw=''
    process.stdin.setEncoding('utf8')
    for await(const part of process.stdin){
      raw+=part
      if(raw.length>65536)return {}
    }
    const parsed=JSON.parse(raw)
    return parsed && typeof parsed==='object'?parsed:{}
  }catch{return {}}
}
const config=await readConfig()
const host=config.DWEAR_TEST_URL
const key=config.DWEAR_TEST_PUBLISHABLE_KEY
const storageOnly=process.argv.includes('--storage-only')
const anon={}
const A={jwt:config.DWEAR_TEST_A},B={jwt:config.DWEAR_TEST_B}
let step='preflight'
function check(ok){if(!ok)throw new Error('check failed')}
const pass=label=>console.log('PASS',label)
const nonce=randomUUID()
async function request(as,path,method='GET',body,headers={},timeout=15000){
  if(storageOnly)check(path==='/auth/v1/user'||path.startsWith('/storage/v1/object/'))
  const res=await fetch(host+path,{method,redirect:'error',signal:AbortSignal.timeout(timeout),
    headers:{apikey:key,...(as.jwt?{Authorization:'Bearer '+as.jwt}:{}),
      ...(body?{'Content-Type':'application/json'}:{}),...headers},
    body:Buffer.isBuffer(body)?body:JSON.stringify(body)})
  const bytes=Buffer.from(await res.arrayBuffer())
  let data
  try{data=JSON.parse(bytes.toString())}catch{/* bytes */}
  return {ok:res.ok,status:res.status,data,bytes}
}
async function identity(as){
  const claims=JSON.parse(Buffer.from(as.jwt.split('.')[1],'base64url'))
  check(claims.role==='authenticated'&&!claims.is_anonymous&&claims.exp>Date.now()/1000)
  const r=await request(as,'/auth/v1/user')
  check(r.ok && r.data.id===claims.sub && r.data.role==='authenticated' && !r.data.is_anonymous)
  as.id=r.data.id
}
const row=(as,table,method='GET',value,owner=as.id,record=value?.record_key)=>
  request(as,'/rest/v1/dwear_'+table+(method==='POST'?'':'?owner_id=eq.'+owner+'&record_key=eq.'+record),
    method,value,{Prefer:'return=representation'})
async function one(p){
  const r=await p
  check(r.ok && Array.isArray(r.data) && r.data.length===1)
  return r.data[0]
}
async function blocked(p,empty=false){
  const r=await p
  check((!r.ok && [401,403].includes(r.status) && r.data?.code==='42501') ||
    (empty && r.ok && Array.isArray(r.data) && !r.data.length))
}
const tables=['images','garments','favorites','journal','preferences']
function fixture(as){
  const image=sha(as.bytes),top=nonce+'-top',bottom=nonce+'-bottom'
  const garment={original_image:image,processed_image:image}
  const outfit={top_key:top,bottom_key:bottom}
  // Disposable project: re-runs use different days, never update a pre-existing row.
  const date=new Date(Date.UTC(2100,0,1+randomBytes(2).readUInt16BE())).toISOString().slice(0,10)
  return {images:{record_key:image},garments:{record_key:top,...garment},
    favorites:{record_key:nonce,...outfit},journal:{record_key:date,...outfit,top_image:image,bottom_image:image},
    preferences:{record_key:nonce}}
}
async function database(){
  for(const me of [A,B]){
    const other=me===A?B:A
    const records=fixture(me)
    for(const table of tables){
      step='Data API '+table+' insert'
      const value={...records[table],owner_id:me.id,payload:{test:nonce}}
      const id=value.record_key
      for(const outsider of [anon,other])await blocked(row(outsider,table,'POST',value))
      const initial=await one(row(me,table,'POST',value))
      check(initial.owner_id===me.id && initial.version===1 && initial.updated_at && !initial.deleted_at)
      if(table==='garments'){
        await one(row(me,table,'POST',{...value,record_key:nonce+'-bottom'}))
        const invalid=await row(me,table,'POST',{...value,record_key:nonce+'-invalid',processed_image:sha(other.bytes)})
        check(invalid.data?.code==='23503')
      }
      step='Data API '+table+' isolation'
      const read=as=>row(as,table,'GET',undefined,me.id,id)
      const update=(as,patch)=>row(as,table,'PATCH',patch,me.id,id)
      const remove=as=>row(as,table,'DELETE',undefined,me.id,id)
      for(const outsider of [anon,other]){
        await blocked(read(outsider),true)
        await blocked(request(outsider,'/rest/v1/dwear_'+table+'?owner_id=eq.'+me.id+'&select=record_key&limit=1'),true)
        await blocked(update(outsider,{payload:{},expected_version:1}),true)
        await blocked(update(outsider,{request_delete:true,expected_version:1}),true)
        await blocked(remove(outsider),true)
      }
      await blocked(update(me,{owner_id:other.id,expected_version:1}))
      await blocked(remove(me))
      check((await one(read(me))).payload.test===nonce)
      step='Data API '+table+' compare-and-swap'
      check((await update(me,{payload:{}})).status===409)
      const pair=await Promise.all([1,2].map(i=>update(me,{payload:{i},expected_version:1})))
      check(pair.filter(r=>r.ok&&r.data[0]?.version===2).length===1 && pair.filter(r=>r.status===409).length===1)
      pass(table+' owner read/write, CAS, anonymous and cross-owner denial')
    }
    // Keep referenced rows live until both outfit tables have been populated.
    for(const table of [...tables].reverse()){
      step='Data API '+table+' tombstone'
      const update=(as,patch)=>row(as,table,'PATCH',patch,me.id,records[table].record_key)
      const deleted=await one(update(me,{expected_version:2,request_delete:true}))
      check(deleted.version===3 && deleted.deleted_at && !Object.keys(deleted.payload).length)
      check((await update(me,{expected_version:3,payload:{}})).status===409)
      check((await one(row(me,table,'GET',undefined,me.id,records[table].record_key))).deleted_at)
    }
    await one(row(me,'garments','PATCH',{expected_version:1,request_delete:true},me.id,nonce+'-bottom'))
    pass('Owner tombstones and stale resurrection denial')
  }
}
async function run(){
  const flags=process.argv.slice(2)
  check(flags.length===(storageOnly?2:1) && flags.includes('--isolated'))
  if(process.env.DWEAR_TEST_STDIN==='1')check((config.DWEAR_STORAGE_ONLY===true)===storageOnly)

  check(/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(host))
  const primary=parseEnv(readFileSync(new URL('../.env.local',import.meta.url),'utf8')).VITE_SUPABASE_URL
  check(primary && new URL(primary).hostname!==new URL(host).hostname)
  check(config.DWEAR_TEST_CONFIRM===new URL(host).hostname && /^sb_publishable_[\w-]+$/.test(key))
  check(A.jwt && B.jwt && A.jwt!==B.jwt)
  step='ordinary identities'
  await identity(A);await identity(B)
  check(A.id!==B.id)
  A.bytes=png();B.bytes=png()
  if(!storageOnly)await database()
  step='Storage'
  await testStorage(request,A,B,anon,console.log)
}
try{await run()}catch{
  console.error('NOT VERIFIED:',step,'- halted.')
  process.exitCode=1
}
