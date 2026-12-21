// Ordinary-user Data API checks. No secrets leave Node or appear in diagnostics.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'

export function restoreProbes(config, owner, stage, send = fetch) {
  async function call(table, key, actor = 'A', patch, insert = false) {
    const query = new URLSearchParams({owner_id:'eq.'+owner, record_key:'eq.'+key})
    const url = config.DWEAR_TEST_URL+'/rest/v1/dwear_'+table+(insert ? '' : '?'+query)
    const headers = {apikey:config.DWEAR_TEST_PUBLISHABLE_KEY, Prefer:'return=representation','Content-Type':'application/json'}
    if (actor !== 'anon') headers.Authorization = 'Bearer '+config['DWEAR_TEST_'+actor]
    const response = await send(url, {
      method:insert?'POST':patch?'PATCH':'GET', headers, body:JSON.stringify(patch),
      redirect:'error', signal:AbortSignal.timeout(15000)
    })
    return {status:response.status, data:await response.json()}
  }
  const one = async promise => {
    const {status,data} = await promise
    assert.ok([200,201].includes(status) && Array.isArray(data) && data.length===1 && data[0].owner_id===owner)
    return data[0]
  }
  async function reject(table, row, change, label, actor='A', missing=false) {
    stage(table+' / '+label)
    // No URL version predicate here. A 200 with zero rows cannot prove trigger CAS.
    const {status,data}=await call(table,row.record_key,actor,change)
    if (actor!=='A') {
      assert.ok((status===200 && Array.isArray(data) && !data.length) ||
        ([401,403].includes(status) && data.code==='42501'))
    } else if (missing) {
      assert.ok(status===400 && ['PGRST204','42703'].includes(data.code))
    } else assert.ok(status===409 && data.code==='PT409')
    assert.deepEqual(await one(call(table,row.record_key)),row)
  }
  return {
    async preflight() {
      for (const table of ['garments','favorites','journal','images','preferences']) {
        stage(table+' / schema cache and owner read')
        const q = new URLSearchParams({owner_id:'eq.'+owner,limit:'0',
          select:'record_key,version,expected_version'+(['images','preferences'].includes(table)?'':',restore_version')})
        const r=await send(config.DWEAR_TEST_URL+'/rest/v1/dwear_'+table+'?'+q,{
          headers:{apikey:config.DWEAR_TEST_PUBLISHABLE_KEY,Authorization:'Bearer '+config.DWEAR_TEST_A},
          redirect:'error',signal:AbortSignal.timeout(15000)})
        assert.ok(r.ok)
        assert.deepEqual(await r.json(),[])
      }
    },
    async forbidden() {
      for (const table of ['images','preferences']) {
        stage(table+' / synthetic tombstone')
        const key=randomBytes(32).toString('hex')
        const created=await one(call(table,key,'A',{owner_id:owner,record_key:key,payload:{test:true}},true))
        assert.ok(created.version===1 && !('restore_version' in created))
        const dead=await one(call(table,key,'A',{expected_version:1,request_delete:true}))
        assert.ok(dead.deleted_at && dead.version===2)
        const payload={format:1,op:randomUUID(),data:table==='images'?{hash:key}:{value:'demo'}}
        const edit={expected_version:2,payload}
        await reject(table,dead,edit,'ordinary resurrection')
        await reject(table,dead,{...edit,restore_version:2},'no recovery column','A',true)
      }
    },
    async negative({job,remote}) {
      const {table,key,value}=job
      const dead=await one(call(table,key))
      assert.deepEqual(dead,remote)
      const v=dead.version
      assert.ok(dead.deleted_at && dead.restore_version===null && v>=2)
      const payload={format:1,op:randomUUID(),data:value}
      const patch={expected_version:v,restore_version:v,payload}
      for (const actor of ['B','anon']) {
        await reject(table,dead,patch,actor+' denied',actor)
      }
      await reject(table,dead,{expected_version:v,payload},'ordinary resurrection')
      await reject(table,dead,{...patch,expected_version:v-1},'stale CAS')
      await reject(table,dead,{...patch,restore_version:v-1},'stale restore')
      await reject(table,dead,{...patch,request_delete:true},'ambiguous intent')
      await reject(table,dead,{...patch,request_delete:null},'null delete intent')
      await reject(table,dead,{...patch,payload:{...payload,op:{}}},'malformed op')
      await reject(table,dead,{...patch,payload:{...payload,format:'1'}},'wrong format')
      const mismatch=table==='journal'?{date:'2000-01-01'}:table==='favorites'?{ref:{}}:{id:'different'}
      await reject(table,dead,{...patch,payload:{...payload,data:{...value,...mismatch}}},'identity mismatch')
    },
    async replay({job,remote},patch) {
      const {table,key}=job
      const live=await one(call(table,key))
      assert.ok(live.version===remote.version+1 && live.deleted_at===null &&
        live.expected_version===null && live.restore_version===null && live.request_delete===false)
      assert.deepEqual(live.payload,patch.payload)
      await reject(table,live,patch,'exact replay')
      await reject(table,live,{...patch,expected_version:live.version,restore_version:live.version},'restore active row')
    }
  }
}
