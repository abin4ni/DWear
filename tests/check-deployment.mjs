import assert from 'node:assert/strict'
import { resolveConfig } from 'vite'
import { verifyTarget } from './cloud-safety.mjs'

const production = 'https://maowwyeuvzlavceyofwv.supabase.co'
const fixture = 'https://bbbbbbbbbbbbbbbbbbbb.supabase.co'
assert.throws(() => verifyTarget(production, 'VITE_SUPABASE_URL=' + fixture), /Not verified/)
console.log('PASS Test launcher rejects production even with a swapped local URL')

process.env.VITE_SUPABASE_URL = fixture
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_fixture'
const config = mode => resolveConfig({mode, logLevel:'silent'}, 'build')
await assert.rejects(config('production'), /Unexpected Supabase project/)
console.log('PASS Production build rejects another Supabase project')
for (const mode of ['guest-test','sync-test']) {
  const { define } = await config(mode)
  assert.equal(define['import.meta.env.VITE_SUPABASE_URL'], '""')
  assert.equal(define['import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY'], '""')
  assert.equal(define['import.meta.env.DWEAR_CLOUD_SYNC'], 'false')
  console.log('PASS', mode, 'has no Auth settings or production sync')
}
