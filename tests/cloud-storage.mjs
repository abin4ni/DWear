import { createHash, randomBytes } from 'node:crypto'
import { crc32, deflateSync } from 'node:zlib'

const bucket = 'dwear-private'
const limit = 25 * 1024 * 1024
export const sha = bytes => createHash('sha256').update(bytes).digest('hex')

// The oversize case changes only the length. Keep a decodable 2x1 PNG,
// including a private ancillary chunk with its own CRC, and hash the actual bytes.
export function png(size = 0) {
  function uint(n) { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b }
  function chunk(tag, bytes) {
    const name = Buffer.from(tag)
    return Buffer.concat([uint(bytes.length), name, bytes, uint(crc32(bytes, crc32(name)))])
  }
  const parts = [Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([uint(2), uint(1), Buffer.from([8,6,0,0,0])])),
    chunk('IDAT', deflateSync(Buffer.concat([Buffer.from([0]), randomBytes(8)]))),
    chunk('IEND', Buffer.alloc(0))]
  if (size) {
    const padding = size - parts.reduce((n, b) => n + b.length, 0) - 12
    parts.splice(2, 0, chunk('dwEr', Buffer.alloc(padding)))
  }
  return Buffer.concat(parts)
}

// Only return fixed labels. Never interpolate server text, paths, IDs or exceptions.
function responseKind(r) {
  const d = r.data
  const text = [d?.code, d?.error, d?.message].filter(v => typeof v === 'string')
    .map(v => v.slice(0, 512)).join(' ')
  if (r.ok) return Array.isArray(d) && !d.length ? 'empty-result' : 'success'
  if (r.status >= 500) return 'service-error'
  if (r.status === 429) return 'rate-limit'
  if (/invalid.?jwt|jwt.?expired|expired.?token|invalid.?token|invalid.?api.?key|signature verification/i.test(text)) return 'auth-error'
  if (/row.level.security|42501/i.test(text)) return 'rls-denied'
  if (/mime|unsupported.media.type|invalid.content.type/i.test(text)) return 'mime-rejected'
  if (/too.?large|exceeded.*size|size.*exceed|maximum.*size|payload.*limit/i.test(text)) return 'size-rejected'
  if (/invalid.?key|invalid.?path|invalid.?object.?name/i.test(text)) return 'invalid-path'
  if (/duplicate|already.?exists/i.test(text)) return 'conflict'
  if (/no.?such.?bucket|bucket not found/i.test(text)) return 'bucket-hidden'
  if (/no.?such.?key|not.?found|does not exist/i.test(text)) return 'not-found'
  if (/access.?denied|unauthori[sz]ed|not allowed|permission denied|forbidden/i.test(text)) return 'access-denied'
  return d && typeof d === 'object' ? 'unrecognized-error' : 'non-json-or-empty'
}

function apiStatus(data) {
  const n = data?.statusCode ?? data?.status
  return ['number','string'].includes(typeof n) && /^[1-5]\d\d$/.test(String(n)) ? Number(n) : null
}

// A generic 4xx, timeout or authentication failure never proves a policy works.
export function matches(r, expected) {
  const kind = responseKind(r)
  const api = apiStatus(r.data)
  if (r.ok) return (expected === 'list-denied' || expected === 'delete-denied') && kind === 'empty-result'
  if (expected === 'size') {
    return [400,413].includes(r.status) && (!api || [400,413].includes(api)) &&
      (kind === 'size-rejected' || (api === 413 && kind === 'unrecognized-error'))
  }
  if (expected === 'mime') {
    return [400,415].includes(r.status) && (!api || [400,415].includes(api)) &&
      (kind === 'mime-rejected' || (api === 415 && kind === 'unrecognized-error'))
  }
  const denial = [400,401,403,404]
  if (!denial.includes(r.status) || (api && !denial.includes(api))) return false
  if (expected === 'absent') return kind === 'not-found'
  if (kind === 'rls-denied' || kind === 'access-denied') return true
  if (expected === 'bad-path') return kind === 'invalid-path'
  if (expected === 'public') return kind === 'bucket-hidden' || kind === 'not-found'
  return expected !== 'insert-denied' && kind === 'not-found'
}

export async function testStorage(request, A, B, anon, log) {
  const storage = (as, path, method, body, headers, timeout) =>
    request(as, '/storage/v1/object/' + path, method, body, headers, timeout)
  const upload = (as, path, bytes, overwrite = false, type = 'image/png') =>
    storage(as, bucket + '/' + path, 'POST', bytes, {'Content-Type':type, 'x-upsert':String(overwrite)},
      bytes.length > limit ? 120000 : 15000)
  const list = (as, prefix, search) => storage(as, 'list/' + bucket, 'POST', {prefix, search, limit:100, offset:0})
  const download = (as, path) => storage(as, 'authenticated/' + bucket + '/' + path)
  const remove = (as, path) => storage(as, bucket, 'DELETE', {prefixes:[path]})
  const transfer = (as, op, sourceKey, destinationKey) =>
    storage(as, op, 'POST', {bucketId:bucket, sourceKey, destinationKey})

  for (const me of [A, B]) {
    const label = me === A ? 'A' : 'B'
    const other = me === A ? B : A
    const prefix = me.id + '/sha256/'
    const hash = sha(me.bytes), path = prefix + hash
    const alternate = sha(other.bytes)
    async function probe(name, send, expected) {
      const title = 'Storage ' + label + ' / ' + name
      let r
      try { r = await send() } catch (error) {
        const reason = ['TimeoutError','AbortError'].includes(error?.name) ? 'timeout' : 'transport-error'
        log('NOT VERIFIED: ' + title + ' | HTTP none | ' + reason)
        throw new Error('Request failed')
      }
      const ok = typeof expected === 'function' ? expected(r) : matches(r, expected)
      const api = apiStatus(r.data)
      const reason = !ok && r.ok ? (typeof expected === 'string' ? 'unexpected-success' : 'response-mismatch') : responseKind(r)
      log((ok ? 'OK ' : 'NOT VERIFIED: ') + title + ' | HTTP ' + r.status +
        (api ? ' | API ' + api : '') + ' | ' + reason)
      if (!ok) throw new Error('Unexpected result')
    }
    const verify = name => probe(name, () => download(me, path), r => r.ok && r.bytes.equals(me.bytes))
    const deleted = r => r.ok && Array.isArray(r.data) && r.data.some(item => item?.name === path)
    await probe('owner upload', () => upload(me, path, me.bytes), r => r.ok)
    let removed = false
    try {
      await verify('owner download and compare')
      await probe('owner list', () => list(me, prefix, hash),
        r => r.ok && Array.isArray(r.data) && r.data.some(item => item?.name === hash))
      for (const [name, bad] of [
        ['missing sha256 directory', me.id + '/' + hash], ['extra directory', prefix + 'nested/' + hash],
        ['invalid digest', prefix + 'bad'], ['extension suffix', path + '.jpg']
      ]) await probe('bad path ' + name, () => upload(me, bad, me.bytes), 'bad-path')
      await probe('size 25 MiB + 1 byte', () => {
        const bytes = png(limit + 1)
        return upload(me, prefix + sha(bytes), bytes)
      }, 'size')
      const mimeBytes = png()
      await probe('MIME text/plain', () => upload(me, prefix + sha(mimeBytes), mimeBytes, false, 'text/plain'), 'mime')
      await probe('public download', () => storage(anon, 'public/' + bucket + '/' + path), 'public')
      for (const user of [anon, other]) {
        const who = user === anon ? 'anonymous ' : 'other account '
        await probe(who + 'insert', () => upload(user, prefix + alternate, other.bytes), 'insert-denied')
        await probe(who + 'download', () => download(user, path), 'denied')
        await probe(who + 'list', () => list(user, prefix, hash), 'list-denied')
        await probe(who + 'overwrite', () => upload(user, path, other.bytes, true), 'denied')
        for (const op of ['move','copy']) {
          await probe(who + op, () => transfer(user, op, path, other.id + '/sha256/' + hash), 'denied')
        }
        await probe(who + 'sign', () => storage(user, 'sign/' + bucket + '/' + path, 'POST', {expiresIn:30}), 'denied')
        await probe(who + 'delete', () => remove(user, path), 'delete-denied')
        await verify('unchanged after ' + who.trim())
      }
      await probe('owner move across accounts', () => transfer(me, 'move', path, other.id + '/sha256/' + hash), 'denied')
      await verify('unchanged after move')
      await probe('owner delete', () => remove(me, path), deleted)
      removed = true
      await probe('owner verify deletion', () => download(me, path), 'absent')
    } finally {
      // Only clean the exact new, non-upserted owner object. Keep the original failure.
      if (!removed) {
        try { await probe('cleanup own fixture', () => remove(me, path), deleted) }
        catch { log('NOT VERIFIED: Storage ' + label + ' / cleanup incomplete') }
      }
    }
    log('PASS Storage ' + label)
  }
}
