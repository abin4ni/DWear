// Offline source checks only. Never execute SQL or claim RLS behavior here.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const sql=readFileSync('supabase/migrations/20261220000100_dwear_foundation.sql','utf8')
const verify=readFileSync('docs/security/verify-foundation.sql','utf8')
const probe=readFileSync('tests/cloud-permissions.mjs','utf8')
for (const name of ['images','garments','favorites','journal','preferences']){
  assert.ok(sql.includes("'dwear_"+name+"'"))
  assert.ok(verify.includes("'dwear_"+name+"'"))
  assert.ok(probe.includes("'"+name+"'"))
}
for(const keyword of ['primary key(owner_id,record_key)','foreign key(owner_id,','force row level security',
  'enable row level security','expected_version is distinct from old.version','clock_timestamp()',
  'new.deleted_at := clock_timestamp()','owner_id = (select auth.uid())','owner_id = (select auth.uid())::text',
  'as restrictive for update','as restrictive for delete','pg_advisory_xact_lock','dwear_internal.applied',
  "bucket_id <> 'dwear-private'","/sha256/"])assert.ok(sql.includes(keyword),keyword)
assert.doesNotMatch(sql,/security definer|(?:insert into|update|delete from) storage\./i)
assert.doesNotMatch(probe,/service_role|sb_secret_/i)
assert.match(verify,/public is false/)
assert.match(verify,/26214400/)
console.log('STATIC PASS migration, owner guards, version and verification checklist present')
for(const options of [[],['--isolated']]){
  const run=spawnSync(process.execPath,['tests/cloud-permissions.mjs',...options],{encoding:'utf8',env:{SystemRoot:process.env.SystemRoot||''}})
  assert.equal(run.status,1)
  assert.match(run.stderr,/NOT VERIFIED: preflight/)
}
console.log('OFFLINE PASS test harness fails closed without staging configuration')
console.log('NOT RUN PostgreSQL migration and real anonymous/A/B API permissions')
