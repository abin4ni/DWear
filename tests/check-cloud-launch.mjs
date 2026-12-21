// Offline only. Never invoke a real login or the permission matrix.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { launch } from './cloud-launch.mjs'

const primary = 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co'
const target = 'https://bbbbbbbbbbbbbbbbbbbb.supabase.co'
const envFile = 'VITE_SUPABASE_URL=' + primary
const confirm = new URL(target).hostname
const emails = [randomUUID()+'@example.com',randomUUID()+'@example.com']
const values = [target, confirm, 'sb_publishable_' + randomUUID(), emails[0], randomUUID(), emails[1], randomUUID()]
const cases = [
  'missing production URL', 'ambiguous production URL', 'production host', 'lookalike host',
  'incorrect confirmation', 'unapproved key', 'empty password', 'personal email', 'same email', 'login denied', 'wrong email',
  'unconfirmed email', 'not ordinary', 'expired', 'long lifetime', 'different issuer',
  'server user mismatch', 'same UUID', 'runner failure', 'success'
]
for (const scenario of cases) {
  const input = [...values]
  let env = envFile, calls = 0, runs = 0
  const ids = [randomUUID(), randomUUID()]
  const output = []
  if (scenario === 'missing production URL') env = ''
  if (scenario === 'ambiguous production URL') env += '\n' + envFile
  if (scenario === 'production host') env = 'VITE_SUPABASE_URL=' + target + '/'
  if (scenario === 'lookalike host') input[0] += '.invalid'
  if (scenario === 'incorrect confirmation') input[1] = 'cancel'
  if (scenario === 'unapproved key') input[2] = 'reject'
  if (scenario === 'empty password') input[4] = ''
  if (scenario === 'personal email') input[3] = 'fixture@invalid.test'
  if (scenario === 'same email') input[5] = input[3]
  if (scenario === 'same UUID') ids[1] = ids[0]
  const request = async (url, options) => {
    const index = Math.floor(calls++ / 2)
    assert.equal(options.redirect, 'error')
    const email = emails[index]
    const user = { email, id: ids[index], role: 'authenticated', email_confirmed_at: new Date().toISOString() }
    if (scenario === 'wrong email') user.email = 'wrong@example.com'
    if (scenario === 'unconfirmed email') user.email_confirmed_at = null
    if (scenario === 'not ordinary') user.role = 'anon'
    if (options.method === 'GET') {
      assert.equal(url, target + '/auth/v1/user')
      if (scenario === 'server user mismatch') user.id = randomUUID()
      return Response.json(user)
    }
    assert.equal(url, target + '/auth/v1/token?grant_type=password')
    const body = JSON.parse(options.body)
    assert.ok(body.email === email && body.password === values[4 + 2*index])
    if (scenario === 'login denied') return new Response(null, {status: 400})
    const claims = {
      role: user.role, sub: user.id, iss: (scenario === 'different issuer' ? primary : target) + '/auth/v1',
      exp: Math.floor(Date.now()/1000) + (scenario === 'expired' ? -1 : 3600)
    }
    const token = 'fixture.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.' + randomUUID()
    return Response.json({ access_token: token, token_type: 'bearer', refresh_token: randomUUID(),
      expires_in: scenario === 'long lifetime' ? 7200 : 3600, user })
  }
  const run = async config => {
    runs++
    assert.equal(calls, 4)
    assert.deepEqual(Object.keys(config).sort(), ['DWEAR_TEST_A','DWEAR_TEST_B','DWEAR_TEST_CONFIRM',
      'DWEAR_TEST_PUBLISHABLE_KEY','DWEAR_TEST_URL'])
    assert.ok(config.DWEAR_TEST_A !== config.DWEAR_TEST_B)
    if (scenario === 'runner failure') throw new Error('Simulated exit')
  }
  const attempt = () => launch('--run', input, env, request, run, message => output.push(message))
  if (scenario === 'success') await attempt()
  else await assert.rejects(attempt, /Not verified|Simulated exit/)
  if (cases.indexOf(scenario) < cases.indexOf('login denied')) assert.equal(calls, 0)
  assert.equal(runs, ['success','runner failure'].includes(scenario) ? 1 : 0)
  assert.ok(!output.some(line => line.includes('fixture.') || values.slice(2).some(value => line.includes(value))))
  console.log('OFFLINE PASS', scenario)
}
