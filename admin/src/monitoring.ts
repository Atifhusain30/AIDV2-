/**
 * Error reporting for the admin website (Sentry project aid-admin). Off unless
 * VITE_SENTRY_ADMIN_DSN is set. Same privacy filter as the app; only the admin's account id is attached.
 */
import * as Sentry from '@sentry/react'
import { scrubBreadcrumb, scrubEvent } from '../../src/lib/sentryScrub'

const DSN = (import.meta.env.VITE_SENTRY_ADMIN_DSN || '').trim()
let started = false

export function initAdminMonitoring(apiBaseUrl: string): void {
  if (started || !DSN) return
  started = true
  const production = import.meta.env.PROD
  const apiOrigin = (() => { try { return new URL(apiBaseUrl).origin } catch { return null } })()
  Sentry.init({
    dsn: DSN,
    release: `aid-admin@${import.meta.env.VITE_APP_VERSION || 'dev'}`,
    environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || (production ? 'production' : 'development'),
    sendDefaultPii: false,
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: production ? 0.1 : 1.0,
    tracePropagationTargets: apiOrigin ? [apiOrigin] : [],
    enableLogs: true,
    beforeSend: scrubEvent,
    beforeSendTransaction: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  })
}

export function setAdminMonitoringUser(id: string | null): void {
  if (started) Sentry.setUser(id ? { id } : null)
}

export { Sentry }
