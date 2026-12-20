// In-memory only. No credentials, network or database.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { crc32, inflateSync } from 'node:zlib'
import { matches, png, sha, testStorage } from './cloud-storage.mjs'

const pass = label => console.log('OFFLINE PASS', label)
const result = (status, data, bytes) => ({ ok: status >= 200 && status < 300, status, data, bytes })
const forbidden = result(400, { statusCode:'403', error:'Unauthorized', message:'new row violates row-level security policy' })
const missing = result(400, { statusCode:'404', error:'NoSuchKey' })
const size = result(400, { statusCode:'413', error:'EntityTooLarge' })
const mime = result(400, { statusCode:415, error:'InvalidMimeType' })
const cases = [
  [forbidden, 'bad-path', true], [result(403, {code:'AccessDenied'}), 'bad-path', true],
  [result(400, {code:'InvalidKey'}), 'bad-path', true], [missing, 'bad-path', false],
  [size, 'size', true], [mime, 'mime', true], [mime, 'size', false], [size, 'mime', false],
  [result(400, {message:'unexpected type'}), 'mime', false],
  [result(415, {message:'unsupported media type'}), 'mime', true],
  [result(413, {code:'PayloadTooLarge'}), 'size', true],
  [result(413), 'size', false], [forbidden, 'size', false], [forbidden, 'mime', false],
  [result(200, []), 'list-denied', true], [result(200, [{}]), 'list-denied', false],
  [result(200, []), 'delete-denied', true], [result(200, []), 'bad-path', false],
  [missing, 'absent', true], [forbidden, 'absent', false],
  [result(403, {message:'Invalid JWT', error:'Unauthorized'}), 'denied', false],
  [result(429, {message:'Access denied'}), 'denied', false],
  [result(502, {message:'Access denied'}), 'denied', false]
]
for (const [response, expected, ok] of cases) assert.equal(matches(response, expected), ok)
pass(cases.length + ' response checks, including HTTP vs API status and failures that must not count as a denial')

function validatePng(bytes) {
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  const chunks = []
  for (let pos = 8; pos < bytes.length;) {
    const length = bytes.readUInt32BE(pos)
    const end = pos + 8 + length
    const type = bytes.toString('ascii', pos + 4, pos + 8)
    assert.equal(crc32(bytes.subarray(pos + 4, end)), bytes.readUInt32BE(end))
    if (type === 'IDAT') assert.equal(inflateSync(bytes.subarray(pos + 8, end)).length, 9)
    chunks.push(type)
    pos = end + 4
  }
  assert.deepEqual(chunks, ['IHDR','dwEr','IDAT','IEND'])
}

const A = {id:randomUUID(), bytes:png()}, B = {id:randomUUID(), bytes:png()}, anon = {}
const canary = randomUUID()
const prefix = '/storage/v1/object/'
const bucket = 'dwear-private/'
for (const scenario of ['normal','bad path accepted','size timeout','unknown MIME error']) {
  const lines = [], objects = new Map(), paths = new Set()
  let badPaths = 0, checkedSize = 0, checkedMime = 0
  async function fake(as, url, method = 'GET', body, headers, timeout) {
    assert.ok(url.startsWith(prefix))
    const route = url.slice(prefix.length)
    if (route.startsWith(bucket) && method === 'POST') {
      const key = route.slice(bucket.length)
      if (!key.startsWith(as.id + '/')) return forbidden
      if (!key.match(/^[a-f0-9-]+\/sha256\/[a-f0-9]{64}$/)) {
        badPaths++
        return scenario === 'bad path accepted' ? result(200, {key:canary}) : forbidden
      }
      assert.equal(key, as.id + '/sha256/' + sha(body))
      assert.ok(!paths.has(key))
      paths.add(key)
      if (body.length > 25 * 1024 * 1024) {
        checkedSize++
        assert.equal(timeout, 120000)
        assert.equal(body.length, 26214401)
        validatePng(body)
        if (scenario === 'size timeout') throw new DOMException(canary,'TimeoutError')
        return size
      }
      if (headers['Content-Type'] === 'text/plain') {
        checkedMime++
        return scenario === 'unknown MIME error' ? result(400, {error:canary, statusCode:canary}) : mime
      }
      objects.set(key, body)
      return result(200, {key})
    }
    if (route.startsWith('authenticated/')) {
      const key = route.slice(('authenticated/' + bucket).length)
      if (!key.startsWith(as.id + '/')) return missing
      return objects.has(key) ? result(200, null, objects.get(key)) : missing
    }
    if (route.startsWith('list/')) {
      return result(200, body.prefix.startsWith(as.id + '/') && objects.has(body.prefix + body.search)
        ? [{name:body.search}] : [])
    }
    if (method === 'DELETE') {
      const [name] = body.prefixes
      return result(200, name.startsWith(as.id + '/') && objects.delete(name) ? [{name}] : [])
    }
    return forbidden
  }
  const run = () => testStorage(fake, A, B, anon, line => lines.push(line))
  if (scenario === 'normal') {
    await run()
    assert.deepEqual([badPaths, checkedSize, checkedMime], [8,2,2])
    assert.deepEqual(lines.filter(l => l.startsWith('PASS')), ['PASS Storage A','PASS Storage B'])
    assert.ok(lines.some(l => l.includes('HTTP 400 | API 415 | mime-rejected')))
  } else {
    await assert.rejects(run)
    const message = lines.find(l => l.startsWith('NOT VERIFIED:'))
    const expected = {
      'bad path accepted':'bad path missing sha256 directory | HTTP 200 | unexpected-success',
      'size timeout':'size 25 MiB + 1 byte | HTTP none | timeout',
      'unknown MIME error':'MIME text/plain | HTTP 400 | unrecognized-error'
    }
    assert.ok(message?.endsWith(expected[scenario]))
    assert.ok(!lines.some(l => l.startsWith('PASS')))
  }
  assert.equal(objects.size, 0)
  assert.ok(![canary, A.id, B.id, ...paths].some(value => lines.join('\n').includes(value)))
  pass(scenario + ', sanitized output and owner cleanup')
}
