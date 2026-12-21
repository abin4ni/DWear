// Test-only Node preload, never imported by either real entry point.
import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { syncBuiltinESMExports } from 'node:module'
import child from 'node:child_process'
import assert from 'node:assert/strict'
import { mockCloud } from './sync-mock.mjs'

const target='https://zzzzzzzzzzzzzzzzzzzz.supabase.co'
const cloud=mockCloud(), accounts=new Map(), probes=new Map()
const spawn=child.spawn
child.spawn=function(file,args,opts){
  if(!/cmd\.exe$/i.test(file))return spawn(file,args,opts)
  assert.ok(args.at(-1).includes('run test:cloud -- --isolated'))
  const proc=new EventEmitter()
  proc.stdin=new EventEmitter()
  proc.stdin.end=raw=>{
    const c=JSON.parse(raw)
    assert.equal(c.DWEAR_TEST_URL,target)
    assert.equal(accounts.size,2)
    for(const which of ['A','B'])assert.ok(accounts.has('Bearer '+c['DWEAR_TEST_'+which]))
    console.log('OFFLINE foundation stub')
    queueMicrotask(()=>proc.emit('close',0))
  }
  return proc
}
syncBuiltinESMExports()

const json=(data,status=200)=>Response.json(data,{status})
globalThis.fetch=async (address,opt)=>{
  const {origin,pathname:path,searchParams:q}=new URL(address)
  assert.equal(origin,target)
  assert.equal(opt.redirect,'error')
  const method=opt.method||'GET', auth=opt.headers.Authorization
  if(path==='/auth/v1/token'){
    const {email,password}=JSON.parse(opt.body)
    assert.match(password,/^mock-[a-f0-9-]{36}$/)
    const id=randomUUID()
    const user={id,email,role:'authenticated',email_confirmed_at:'fixture'}
    const claims={iss:origin+'/auth/v1',role:user.role,sub:id,exp:Math.floor(Date.now()/1000)+3000}
    const token='fixture.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.fixture'
    accounts.set('Bearer '+token,user)
    return json({user,access_token:token,token_type:'Bearer',expires_in:3000})
  }
  const user=accounts.get(auth)
  if(path==='/auth/v1/user')return json(user)
  if(q.get('limit')==='0')return process.env.DWEAR_FIXTURE==='fail'?json({},503):json([])
  if(!user)return json({code:'42501'},401)
  const table=path.split('dwear_')[1], key=q.get('record_key')?.slice(3)
  if(q.has('owner_id')&&q.get('owner_id')!=='eq.'+user.id)return json([])
  if(table && method==='POST'){
    const data=JSON.parse(opt.body)
    if(data.payload.test===true){
      const row={...data,version:1}
      probes.set(data.record_key,row)
      return json([row],201)
    }
  }
  if(probes.has(key)){
    const row=probes.get(key)
    if(method==='GET')return json([row])
    const patch=JSON.parse(opt.body)
    if(patch.request_delete){
      Object.assign(row,{version:2,deleted_at:'deleted',payload:{}})
      return json([row])
    }
    return patch.restore_version?json({code:'PGRST204'},400):json({code:'PT409'},409)
  }
  // Direct negative probes intentionally omit version in the query.
  if(method==='PATCH'&&!q.has('version'))return json({code:'PT409'},409)
  const reply=await cloud.route(user.id)({
    method:()=>method,headers:()=>Object.fromEntries(new Headers(opt.headers)),
    postDataJSON:()=>JSON.parse(opt.body),postDataBuffer:()=>opt.body
  },path,q)
  if(reply.body)return new Response(reply.body,{headers:{'Content-Type':reply.contentType}})
  if(table&&Array.isArray(reply.json)&&!q.has('select')){
    for(const row of reply.json)Object.assign(row,{request_delete:false,expected_version:null})
  }
  return json(reply.json,reply.status)
}
