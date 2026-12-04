import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { sentryVitePlugin } from '@sentry/vite-plugin'

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }

// Separate site from the mobile app so admin code never ships in the App Store build.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  envDir: fileURLToPath(new URL('..', import.meta.url)),
  plugins: [
    react(),
    // Source maps to Sentry project aid-admin only when SENTRY_AUTH_TOKEN is set; deleted after upload.
    ...(process.env.SENTRY_AUTH_TOKEN ? [sentryVitePlugin({
      org: 'dynamic-management',
      project: 'aid-admin',
      authToken: process.env.SENTRY_AUTH_TOKEN,
      release: { name: `aid-admin@${version}` },
      sourcemaps: { filesToDeleteAfterUpload: ['../dist-admin/**/*.map'] },
      telemetry: false,
    })] : []),
  ],
  define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(version) },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 5173, strictPort: true },
  build: { outDir: '../dist-admin', emptyOutDir: true, sourcemap: process.env.SENTRY_AUTH_TOKEN ? 'hidden' : false },
})
