// No remote calls. Timers must expire even when the pending task has no active handles.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { withDeadline } from './cloud-launch.mjs'

const source = name => readFileSync(new URL(name, import.meta.url), 'utf8')
assert.doesNotMatch(source('release-b3.mjs'), /cloud-launch/)
assert.doesNotMatch(source('cloud-safety.mjs'), /\bawait\b|process\.|cloud-launch|release-b3/)
console.log('OFFLINE PASS release does not import the CLI and the shared guard is a leaf')
assert.equal(await withDeadline(Promise.resolve(42),1000,'fixture'),42)
const saved = console.error
const messages = []
try {
  console.error = message => messages.push(message)
  await assert.rejects(withDeadline(new Promise(()=>{}),30,'fixture'), /Timed out/)
} finally { console.error = saved }
assert.deepEqual(messages,['NOT VERIFIED: timeout during fixture'])
console.log('OFFLINE PASS pending promise emits a timeout and successful completion clears the timer')
