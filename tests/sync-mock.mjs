import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'

export function mockCloud(){
  const rows=new Map(),blobs=new Map(),faults=[]
  const cloud={rows,blobs,faults,requests:0,posts:0,pages:0,downloads:0, delay:0,limit:2,
    failUpload:0,loseWrite:0,failPage:0,corrupt:false,failReads:0,hold:null,expected:0}
  const failure=status=>{cloud.expected++;return {status,json:{}}}
  cloud.route=id=>async(req,path,q)=>{
    cloud.requests++
    try{
      if(cloud.hold)await cloud.hold
      if(cloud.delay)await new Promise(r=>setTimeout(r,cloud.delay))
      const method=req.method()
      if(path.startsWith('/storage/')){
        const key=path.split('/').at(-1)
        assert.equal(path,'/storage/v1/object/'+(method==='GET'?'authenticated/':'')+'dwear-private/'+id+'/sha256/'+key)
        const name=id+'/'+key
        if(method==='GET'){
          cloud.downloads++
          const stored=blobs.get(name)
          assert.ok(stored)
          return cloud.corrupt?{...stored,body:Buffer.from('broken')}:stored
        }
        assert.equal(method,'POST')
        assert.equal(req.headers()['x-upsert'],'false')
        const body=req.postDataBuffer()
        assert.equal(createHash('sha256').update(body).digest('hex'),key)
        if(cloud.failUpload-->0)return failure(503)
        if(blobs.has(name))return failure(409)
        blobs.set(name,{body,contentType:req.headers()['content-type']})
        return {json:{}}
      }
      const table=path.split('dwear_')[1]
      assert.ok(['images','garments','favorites','journal','preferences'].includes(table))
      const prefix=id+'/'+table+'/'
      if(method!=='POST')assert.equal(q.get('owner_id'),'eq.'+id)
      if(method==='GET'){
        if(cloud.failReads-->0)return failure(503)
        if(q.get('order')==='updated_at.desc,record_key.desc'){
          assert.equal(table,'garments')
          assert.equal(q.get('limit'),'1')
          const latest=[...rows.entries()].filter(([k])=>k.startsWith(prefix))
            .map(([,r])=>r).sort((a,b)=>b.updated_at.localeCompare(a.updated_at)||b.record_key.localeCompare(a.record_key))[0]
          return {json:latest?[latest]:[]}
        }
        if(q.has('select')){
          cloud.pages++
          assert.equal(q.get('order'),'record_key.asc')
          const after=q.get('record_key')?.slice(3)??''
          if(after&&cloud.failPage-->0)return failure(503)
          const result=[...rows.entries()].filter(([k,r])=>k.startsWith(prefix)&&r.record_key>after)
            .map(([,r])=>r).sort((a,b)=>a.record_key<b.record_key?-1:1).slice(0,cloud.limit)
          return {json:result.map(({owner_id,record_key,version,updated_at,deleted_at})=>({owner_id,record_key,version,updated_at,deleted_at}))}
        }
        const found=rows.get(prefix+q.get('record_key').slice(3))
        return {json:found?[found]:[]}
      }
      const change=req.postDataJSON()
      const key=method==='POST'?change.record_key:q.get('record_key').slice(3)
      const current=rows.get(prefix+key)
      if(method==='POST'){
        assert.equal(change.owner_id,id)
        if(current)return failure(409)
      }else{
        assert.equal(method,'PATCH')
        if(!current||q.get('version')!=='eq.'+current.version)return {json:[]}
        if((current.deleted_at?change.restore_version!==current.version:change.restore_version!==undefined)||change.expected_version!==current.version)return failure(409)
      }
      if(table==='images')assert.ok(blobs.has(id+'/'+key))
      for(const [k,v] of Object.entries(change)){
        if(!v||k==='record_key')continue
        if(k.endsWith('_key'))assert.ok(rows.has(id+'/garments/'+v))
        if(k.endsWith('_image'))assert.ok(rows.has(id+'/images/'+v))
      }
      const now=cloud.liveClock?new Date().toISOString():'2026-12-21T01:23:00.000Z'
      const row={...current,...change,version:(current?.version??0)+1,updated_at:now,deleted_at:change.request_delete?now:null}
      if(row.deleted_at)row.payload={}
      if(['favorites','journal','garments'].includes(table))row.restore_version=null
      delete row.request_delete
      delete row.expected_version
      rows.set(prefix+key,row)
      cloud.posts++
      if(cloud.loseWrite-->0)return failure(503)
      return {json:[row]}
    }catch(error){
      faults.push(error.stack.split('\n').find(l=>l.includes('sync-mock.mjs:'))?.match(/mjs:\d+/)?.[0]||'unexpected')
      return failure(500)
    }
  }
  return cloud
}
