// Interactive B.1 launcher. No browser storage, SDK session persistence or token files.
import { spawn } from 'node:child_process'
import { accessSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { requireCheck, uuid, verifyTarget } from './cloud-safety.mjs'
export { verifyTarget } from './cloud-safety.mjs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))

async function login(request, host, key, email, password) {
  const headers = { apikey: key, 'Content-Type': 'application/json' }
  async function auth(path, options) {
    const response = await request(host + '/auth/v1/' + path, {
      ...options, redirect: 'error', signal: AbortSignal.timeout(15000)
    })
    requireCheck(response.ok)
    return response.json()
  }
  const { access_token: token, user, expires_in: ttl, token_type: type } = await auth('token?grant_type=password', {
    method: 'POST', headers, body: JSON.stringify({ email, password })
  })
  requireCheck(type?.toLowerCase() === 'bearer' && Number.isInteger(ttl) && ttl > 0 && ttl <= 3600)
  requireCheck(typeof token === 'string' && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token))
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url'))
  const now = Date.now() / 1000
  requireCheck(claims.iss === host + '/auth/v1' && claims.role === 'authenticated' && !claims.is_anonymous)
  requireCheck(Number.isInteger(claims.exp) && claims.exp > now && claims.exp <= now + 3660)
  // Local claims are only a filter. Require the Auth server to verify this exact user.
  const current = await auth('user', { method: 'GET', headers: { ...headers, Authorization: 'Bearer ' + token } })
  for (const account of [user, current]) {
    requireCheck(uuid.test(account.id) && account.id === claims.sub && account.email === email)
    requireCheck(account.role === 'authenticated' && !account.is_anonymous && account.email_confirmed_at)
  }
  return { id: current.id.toLowerCase(), token }
}

function runCloud(config, storageOnly) {
  // npm passes stdin to the test process. Never put credentials in argv or process.env.
  const env = { ...process.env }
  for (const name of Object.keys(env)) {
    if (/^(DWEAR_TEST_|npm_config_(logs_max|ignore_scripts|loglevel)$)/i.test(name)) delete env[name]
  }
  env.DWEAR_TEST_STDIN = '1'
  env.npm_config_ignore_scripts = 'true' // only the explicit test:cloud script
  env.npm_config_logs_max = '0'
  env.npm_config_loglevel = 'silent'
  const npm = join(dirname(process.execPath), 'npm.cmd')
  const shell = join(process.env.SystemRoot, 'System32', 'cmd.exe')
  const args = storageOnly ? ' --storage-only' : ''
  return new Promise((resolve, reject) => {
    const child = spawn(shell, ['/d', '/s', '/c', '""' + npm + '" run test:cloud -- --isolated' + args + '"'], {
      cwd: root, env, windowsVerbatimArguments: true, stdio: ['pipe', 'inherit', 'inherit']
    })
    child.on('error', reject)
    child.stdin.on('error', reject)
    child.on('close', code => code === 0 ? resolve() : reject(new Error('Not verified')))
    child.stdin.end(JSON.stringify(config))
  })
}

export async function withDeadline(task, ms, stage) {
  let timer
  try {
    return await Promise.race([task, new Promise((_, reject) => {
      timer = setTimeout(() => {
        console.error('NOT VERIFIED: timeout during ' + stage)
        reject(new Error('Timed out'))
      }, ms)
    })])
  } finally { clearTimeout(timer) }
}

export async function launch(mode, lines, envFile, request, run, report, storageOnly = false, preview = false, readiness = false) {
  const [host, confirm, key, emailA, passwordA, emailB, passwordB] = lines
  const emails = [emailA, emailB]
  verifyTarget(host, envFile)
  if (mode === '--check-target' && lines.length === 1) return
  requireCheck(mode === '--run' && lines.length === 7 && confirm === new URL(host).hostname)
  requireCheck(/^sb_publishable_[\w-]+$/.test(key) && passwordA && passwordB)
  requireCheck(emailA !== emailB && emails.every(email=>/^[a-z0-9._+-]+@example\.com$/.test(email)))
  const accounts = []
  for (const [index, password] of [passwordA, passwordB].entries()) {
    report('Checking ordinary account ' + (index ? 'B' : 'A'))
    accounts.push(await login(request, host, key, emails[index], password))
  }
  const [a, b] = accounts
  requireCheck(a.id !== b.id && a.token !== b.token)
  report(readiness?'Verified A/B. C.3 scoped exercise.':preview?'Verified A/B. DWear-Test sync preview.':storageOnly ? 'Verified A/B. Storage only. Data API skipped.' : 'Verified A/B. Full permission tests.')
  await run({
    DWEAR_TEST_URL: host, DWEAR_TEST_CONFIRM: confirm, DWEAR_TEST_PUBLISHABLE_KEY: key,
    DWEAR_TEST_A: a.token, DWEAR_TEST_B: b.token,
    ...(storageOnly ? { DWEAR_STORAGE_ONLY: true } : {})
  }, storageOnly)
  report(readiness?'C.3 checks completed.':preview?'Sync preview closed.':storageOnly ? 'Storage-only tests completed successfully.' : 'Cloud permission tests completed successfully.')
}

if (typeof import.meta.main !== 'boolean') throw new Error('Use Node.js 24.2 or later.')
if (import.meta.main) {
  try {
    accessSync(join(dirname(process.execPath), 'npm.cmd'))
    const scripts = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts
    requireCheck(scripts['test:cloud'] === 'node tests/cloud-permissions.mjs')
    let raw = ''
    process.stdin.setEncoding('utf8')
    for await (const part of process.stdin) {
      raw += part
      requireCheck(raw.length < 16384)
    }
    const lines = raw.replace(/^\uFEFF/, '').replace(/\r?\n$/, '').split(/\r?\n/)
    const primary = readFileSync(join(root, '.env.local'), 'utf8')
    const storageOnly = process.argv[3] === '--storage-only'
    const preview = process.argv[3] === '--sync-preview'
    const readiness = process.argv[3] === '--readiness-c3'
    const release = process.argv[3] === '--release-b3'
    requireCheck(process.argv.length === (storageOnly || preview || release || readiness ? 4 : 3))
    const run=readiness ? async config => {
      const { readinessC3 } = await withDeadline(import('./release-b3.mjs'),45000,'module loading')
      await readinessC3(config)
    } : release ? async config => {
      console.log('B.3 launcher: loading browser checks')
      const { releaseB3 } = await withDeadline(import('./release-b3.mjs'), 45000, 'module loading')
      await releaseB3(config, () => runCloud(config, false))
    } : preview ? (await import('./sync-browser.mjs')).syncPreview : runCloud
    await launch(process.argv[2], lines, primary, fetch, run, console.log, storageOnly, preview, readiness)
  } catch {
    console.error('NOT VERIFIED. Check the last stage above. No credentials or server responses shown.')
    process.exitCode = 1
  }
}
