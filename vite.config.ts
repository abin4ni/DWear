import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ command, isPreview, mode }) => {
  const env = loadEnv(mode, '.', 'VITE_SUPABASE_')
  const url = env.VITE_SUPABASE_URL?.trim().replace(/\/$/, '') ?? ''
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''
  const valid = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && /^sb_publishable_[\w-]+$/.test(key)
  return {
    base: command === 'build' || isPreview ? '/DWear/' : '/',
    // Explicit allowlist prevents accidental bundling of unrelated VITE_ fields.
    envPrefix: 'DWEAR_PUBLIC_',
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(valid ? url : ''),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(valid ? key : ''),
    },
  }
})
