// Strictly offline: source contracts and injected API responses. No live credentials or SQL.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { restoreProbes } from './restore-probes.mjs'

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8').replaceAll('\r\n','\n')
const sql=read('docs/security/20261221000300_restore.sql')
const verify=read('docs/security/verify-restore.sql')
const pass=s=>console.log('OFFLINE PASS',s)
assert.match(sql,/begin;[\s\S]+20261220000100[\s\S]+20261221000200[\s\S]+20261221000300[\s\S]+commit;/)
assert.doesNotMatch(sql,/security definer|(?:create|drop|alter) policy|disable row|(?:insert into|update|delete from) storage\./i)
assert.match(sql,/security invoker set search_path = pg_catalog/)
assert.match(sql,/foreach t in array array\['dwear_garments','dwear_favorites','dwear_journal'\]/)
assert.match(sql,/if tg_table_name in \('dwear_images','dwear_preferences'\)\s+or requested is distinct from old.version/)
assert.match(sql,/check \(restore_version is null\)/)
assert.match(sql,/grant update \(restore_version\) on public.%I to authenticated/)
pass('B.1 prerequisite, transaction, three-table grant, two-table denial, invoker and no policy DDL')
const body=sql.split('as $fn$')[1].split('end $fn$;')[0]
for(const term of ['new.restore_version := null','new.expected_version is distinct from old.version',
  'requested is distinct from old.version','new.request_delete is distinct from false',
  'auth.uid() is distinct from old.owner_id',"auth.jwt()->>'is_anonymous'",
  'new.record_key is distinct from old.record_key','new.owner_id is distinct from old.owner_id',
  'new.version := old.version + 1','new.expected_version := null','new.request_delete := false',
  'Invalid garment identity','Invalid journal reference','Invalid favorite reference',
  'Explicit versioned recovery required','Not deleted'])assert.ok(body.includes(term),term)
assert.equal(body.match(/^\s*if /gm).length,body.match(/end if;/g).length)
assert.equal(body.match(/new.deleted_at := null;/g).length,2)
assert.match(body,/\{12\}\$' then/)
pass('CAS, restore guard, auth, identity, op format, deletion and reset source checks')
assert.match(verify,/begin read only;/)
assert.ok(verify.includes(sql.split('  if (\nwith wanted')[1].split('\nfrom review')[0]))
assert.doesNotMatch(verify,/^\s*(alter|grant|revoke|update|delete|insert|create|drop|call|do)\b/im)
pass('Read-only catalog check matches the transaction gate')

const owner=randomUUID(), key=randomUUID()
const config={DWEAR_TEST_URL:'https://offline.invalid',DWEAR_TEST_A:randomUUID(),DWEAR_TEST_B:randomUUID()}
const job={table:'garments',key,value:{id:key}}
const remote={owner_id:owner,record_key:key,version:3,deleted_at:'deleted',restore_version:null}
function fake(mode){
  let reads=0,checks=0
  const send=async (url,opt)=>{
    assert.equal(new URL(url).origin,'https://offline.invalid')
    assert.equal(opt.redirect,'error')
    assert.equal(new URL(url).searchParams.get('version'),null)
    const a=opt.headers.Authorization==='Bearer '+config.DWEAR_TEST_A
    if(opt.method==='GET'){
      assert.ok(a)
      reads++
      return Response.json([{...remote,version:mode==='changed'&&reads>1?4:3}])
    }
    checks++
    assert.equal(opt.method,'PATCH')
    if(mode==='network')throw Error('offline')
    if(mode==='unexpected')return Response.json([remote])
    if(mode==='server')return Response.json({},{status:500})
    if(!a)return opt.headers.Authorization?Response.json([]):Response.json({code:'42501'},{status:401})
    if(mode==='empty')return Response.json([])
    return Response.json({code:mode==='unrelated'?'23505':'PT409'},{status:409})
  }
  return async()=>{
    await restoreProbes(config,owner,()=>{},send).negative({job,remote})
    assert.equal(checks,10)
    assert.equal(reads,11)
  }
}
await fake('ok')()
pass('Injected API verifies denial categories and rereads after all ten requests')
for(const mode of ['changed','unexpected','server','network','empty','unrelated']){
  await assert.rejects(fake(mode))
  pass('Probe rejects '+mode+' response')
}
console.log('No SQL execution or live permission verdict.')
