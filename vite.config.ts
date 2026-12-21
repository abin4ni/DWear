import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ command, isPreview, mode }) => {
  // Sync test pages are built in memory by the isolated launcher. Never inherit production Auth.
  const isolated = mode === 'sync-test'
  const env = isolated ? {} : loadEnv(mode, '.', 'VITE_SUPABASE_')
  const url = env.VITE_SUPABASE_URL?.trim().replace(/\/$/, '') ?? ''
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''
  const valid = mode !== 'guest-test' && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && /^sb_publishable_[\w-]+$/.test(key)
  return {
    base: command === 'build' || isPreview ? '/DWear/' : '/',
    build: { outDir: isolated ? 'node_modules/.dwear-sync-test' : mode === 'guest-test' ? 'node_modules/.dwear-guest-test' : 'dist' },
    envPrefix: 'DWEAR_PUBLIC_',
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(valid ? url : ''),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(valid ? key : ''),
    },
  }
})
