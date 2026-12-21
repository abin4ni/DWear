import { defineConfig, loadEnv } from 'vite'

// Match only the loading indicator's style attribute in index.html.
function securityHeaders(authOrigin: string) {
  const connect = ["'self'", authOrigin, 'https://geocoding-api.open-meteo.com', 'https://api.open-meteo.com']
  return {
    'Content-Security-Policy': [
      "default-src 'self'", "script-src 'self'", "style-src 'self'",
      "style-src-attr 'unsafe-hashes' 'sha256-oJ09hmozvV4Yh3Q9TWjZOOYW2qusBtGW5repVCmQE0A='",
      "img-src 'self' data: blob:", 'connect-src ' + connect.filter(Boolean).join(' '),
      "worker-src 'self'", "object-src 'none'", "base-uri 'none'",
      "form-action 'self'", "frame-ancestors 'none'",
    ].join('; '),
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  }
}

export default defineConfig(({ command, isPreview, mode }) => {
  // Sync test pages are built in memory by the isolated launcher. Never inherit production Auth.
  const isolated = mode === 'sync-test'
  const env = isolated ? {} : loadEnv(mode, '.', 'VITE_SUPABASE_')
  const url = env.VITE_SUPABASE_URL?.trim().replace(/\/$/, '') ?? ''
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''
  const productionUrl = 'https://maowwyeuvzlavceyofwv.supabase.co'
  if (!isolated && mode !== 'guest-test' && url && url !== (mode === 'auth-test' ? 'https://fixture-only.supabase.co' : productionUrl)) {
    throw new Error('Unexpected Supabase project for DWear. Check VITE_SUPABASE_URL.')
  }
  const valid = mode !== 'guest-test' && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && /^sb_publishable_[\w-]+$/.test(key)
  const launch = command === 'build' && mode === 'production' && valid &&
    url === productionUrl && process.env.DWEAR_CLOUD_SYNC === 'enabled'
  const headers = securityHeaders(valid ? url : '')
  let rootBuild = false
  return {
    preview: { headers },
    plugins: [{
      name: 'dwear-cloudflare-headers',
      apply: 'build',
      configResolved(config) {
        rootBuild = config.mode === 'production' && config.base === '/'
      },
      generateBundle() {
        if (!rootBuild) return
        const rules = Object.entries(headers).map(([name, value]) => '  ' + name + ': ' + value)
        this.emitFile({ type: 'asset', fileName: '_headers', source: ['/*', ...rules, ''].join('\n') })
      },
    }],
    base: command === 'build' || isPreview ? '/DWear/' : '/',
    build: { outDir: isolated ? 'node_modules/.dwear-sync-test' : mode === 'guest-test' ? 'node_modules/.dwear-guest-test' : 'dist' },
    envPrefix: 'DWEAR_PUBLIC_',
    define: {
      'import.meta.env.DWEAR_CLOUD_SYNC': JSON.stringify(launch),
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(valid ? url : ''),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(valid ? key : ''),
    },
  }
})
