// Leaf module. Both entry points validate independently without importing a CLI.
import { parseEnv } from 'node:util'

const origin = /^https:\/\/[a-z0-9]{20}\.supabase\.co$/
export const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
export function requireCheck(ok) {
  if (!ok) throw new Error('Not verified')
}

export function verifyTarget(target, envFile) {
  requireCheck(envFile.match(/^\s*(?:export\s+)?VITE_SUPABASE_URL\s*=/gm)?.length === 1)
  const primary = parseEnv(envFile).VITE_SUPABASE_URL?.replace(/\/$/, '')
  requireCheck(origin.test(primary) && origin.test(target))
  // Reject production even if the local comparison URL was accidentally changed.
  requireCheck(target !== 'https://maowwyeuvzlavceyofwv.supabase.co')
  requireCheck(new URL(target).hostname !== new URL(primary).hostname)
}
