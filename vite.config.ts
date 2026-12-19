import { defineConfig } from 'vite'

export default defineConfig(({ command, isPreview }) => ({
  // Keep local development at / and preview the build at the Pages project URL.
  base: command === 'build' || isPreview ? '/DWear/' : '/',
}))
