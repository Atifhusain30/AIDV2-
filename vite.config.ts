import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { sentryVitePlugin } from '@sentry/vite-plugin'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export default defineConfig({
  plugins: [
    react(),
    // Readable production stack traces: when SENTRY_AUTH_TOKEN is set (release builds only), upload
    // source maps to Sentry project aid-app, then delete them so they never ship inside the app.
    ...(process.env.SENTRY_AUTH_TOKEN ? [sentryVitePlugin({
      org: 'dynamic-management',
      project: 'aid-app',
      authToken: process.env.SENTRY_AUTH_TOKEN,
      release: { name: `aid-app@${version}` },
      sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
      telemetry: false,
    })] : []),
  ],
  // Release name for error reports (aid-app@<version>).
  define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(version) },
  base: '/',
  server: {
    port: 3000,
    open: true
  },
  build: {
    outDir: 'dist',
    // 'hidden': maps are made only for the Sentry upload (then deleted); the app never links to them.
    sourcemap: process.env.SENTRY_AUTH_TOKEN ? 'hidden' : false,
    minify: 'esbuild',
    rollupOptions: {
      output: {
        // F6: library code in its own long-lived files (an app update that only changes AID code
        // doesn't re-download them). "maps" (Leaflet) and "stripe" are reached only from lazy-loaded
        // screens, so they download when first needed. React, framer-motion and Supabase are all
        // needed for the first screen, so they share one "vendor" file: measured at Fast 3G, a
        // separate Supabase file cost an extra round trip (~0.3 s slower to the first screen).
        manualChunks(id) {
          // Leaflet's stylesheet stays in the main CSS (imported in main.tsx, before rebrand.css,
          // whose map overrides depend on coming after it); only Leaflet's JS goes to "maps".
          if (!id.includes('node_modules') || /\.css($|\?)/.test(id)) return undefined
          // Sentry starts before the first screen (to catch startup crashes), so it joins "vendor".
          if (/node_modules\/(react|react-dom|scheduler|framer-motion|@supabase|@sentry|@sentry-internal)\//.test(id)) return 'vendor'
          if (/node_modules\/(leaflet|react-leaflet|@react-leaflet)\//.test(id)) return 'maps'
          if (/node_modules\/@stripe\//.test(id)) return 'stripe'
          return undefined
        }
      }
    }
  },
  test: {
    setupFiles: ['src/test/setup.ts'],
    exclude: ['server/**', 'node_modules/**', 'dist/**', 'ios/**'],
  }
})
