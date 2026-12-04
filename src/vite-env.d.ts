/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_STRIPE_PUBLISHABLE_KEY: string
  readonly VITE_API_URL: string
  /** G6: MapTiler maps + address search (public client key; restrict by origin in MapTiler). */
  readonly VITE_MAPTILER_KEY?: string
  /** Error reporting (Sentry projects aid-app / aid-admin). Empty = off. */
  readonly VITE_SENTRY_DSN?: string
  readonly VITE_SENTRY_ADMIN_DSN?: string
  readonly VITE_SENTRY_ENVIRONMENT?: string
  /** package.json version, injected at build time (vite.config.ts). */
  readonly VITE_APP_VERSION?: string
  readonly DEV: boolean
  readonly PROD: boolean
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
