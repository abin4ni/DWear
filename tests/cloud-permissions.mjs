// Opt-in ONLY. Uses HTTPS Data/Storage APIs with ordinary identities, never SQL.
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { crc32, deflateSync } from 'node:zlib'

const config=process.env
const host=config.DWEAR_TEST_URL
const key=config.DWEAR_TEST_PUBLISHABLE_KEY
const bucket='dwear-private'
const anon={}
const A={jwt:config.DWEAR_TEST_A},B={jwt:config.DWEAR_TEST_B}
let step='preflight'
function check(ok){if(!ok)throw new Error('check failed')}
const pass=label=>console.log('PASS',label)
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const nonce=randomUUID()
function png(){
  function uint(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
  function chunk(tag,bytes){
    const body=Buffer.concat([Buffer.from(tag),bytes])
    return Buffer.concat([uint(bytes.length),body,uint(crc32(body))])
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([uint(2),uint(1),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',deflateSync(Buffer.concat([Buffer.from([0]),randomBytes(8)]))),
    chunk('IEND',Buffer.alloc(0))])
}
async function request(as,path,method='GET',body,headers={}){
  const res=await fetch(host+path,{method,redirect:'error',signal:AbortSignal.timeout(15000),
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
const storage=(as,path,method,body,headers)=>request(as,'/storage/v1/object/'+path,method,body,headers)
const upload=(as,path,bytes,overwrite=false,type='image/png')=>
  storage(as,bucket+'/'+path,'POST',bytes,{'Content-Type':type,'x-upsert':String(overwrite)})
const list=(as,prefix)=>storage(as,'list/'+bucket,'POST',{prefix,limit:100,offset:0})
const download=(as,path)=>storage(as,'authenticated/'+bucket+'/'+path)
const remove=(as,path)=>storage(as,bucket,'DELETE',{prefixes:[path]})
const move=(as,path,to)=>storage(as,'move','POST',{bucketId:bucket,sourceKey:path,destinationKey:to})
async function denied(p,empty=false){
  const r=await p
  if(empty && r.ok && Array.isArray(r.data) && !r.data.length)return
  check(!r.ok && [400,401,403,404].includes(r.status) &&
    /denied|not.?found|security|unauthori[sz]ed|not allowed|permission|does not exist|forbidden/i.test(JSON.stringify(r.data)))
}
async function objects(){
  for(const me of [A,B]){
    const other=me===A?B:A
    const prefix=me.id+'/sha256/',hash=sha(me.bytes),path=prefix+hash
    const alternate=sha(png())
    step='Storage owner creation'
    check((await upload(me,path,me.bytes)).ok)
    const verify=async()=>{
      const r=await download(me,path)
      check(r.ok && r.bytes.equals(me.bytes))
    }
    await verify()
    check((await list(me,prefix)).data.some(item=>item.name===hash))
    step='Storage malformed paths and MIME'
    for(const bad of [me.id+'/'+hash,prefix+'nested/'+hash,prefix+'bad',prefix+hash+'.jpg']){
      await denied(upload(me,bad,me.bytes))
    }
    const tooLarge=await upload(me,prefix+alternate,Buffer.alloc(25*1024*1024+1))
    check(tooLarge.status===413 || (tooLarge.status===400 && /size|large/i.test(JSON.stringify(tooLarge.data))))
    const mime=await upload(me,prefix+alternate,me.bytes,false,'text/plain')
    check([400,415].includes(mime.status)&&/mime|type/i.test(JSON.stringify(mime.data)))
    step='Storage anonymous and cross-owner denial'
    await denied(storage(anon,'public/'+bucket+'/'+path))
    for(const outsider of [anon,other]){
      await denied(upload(outsider,prefix+alternate,other.bytes))
      await denied(download(outsider,path))
      await denied(list(outsider,prefix),true)
      await denied(upload(outsider,path,other.bytes,true))
      await denied(move(outsider,path,other.id+'/sha256/'+alternate))
      await denied(storage(outsider,'copy','POST',{bucketId:bucket,sourceKey:path,destinationKey:other.id+'/sha256/'+alternate}))
      await denied(storage(outsider,'sign/'+bucket+'/'+path,'POST',{expiresIn:30}))
      await denied(remove(outsider,path),true)
      await verify()
    }
    step='Storage immutable path and owner removal'
    await denied(move(me,path,other.id+'/sha256/'+alternate))
    await verify()
    check((await remove(me,path)).ok)
    await denied(download(me,path))
    pass('Private object create/list/download/delete, invalid MIME/path and outsider denial')
  }
}
async function run(){
  check(process.argv.includes('--isolated') && /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(host))
  const primary=parseEnv(readFileSync(new URL('../.env.local',import.meta.url),'utf8')).VITE_SUPABASE_URL
  check(primary && new URL(primary).hostname!==new URL(host).hostname)
  check(config.DWEAR_TEST_CONFIRM===new URL(host).hostname && /^sb_publishable_[\w-]+$/.test(key))
  check(A.jwt && B.jwt && A.jwt!==B.jwt)
  step='ordinary identities'
  await identity(A);await identity(B)
  check(A.id!==B.id)
  A.bytes=png();B.bytes=png()
  await database()
  await objects()
}
try{await run()}catch{
  console.error('NOT VERIFIED:',step,'— halted. Use only disposable staging with two ordinary test users.')
  process.exitCode=1
}
