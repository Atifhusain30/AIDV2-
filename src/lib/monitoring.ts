/**
 * H-monitoring: crash + error reporting for the customer/driver app (Sentry project aid-app).
 * Off unless VITE_SENTRY_DSN is set. Native iOS crashes are captured by the Capacitor SDK;
 * JavaScript errors and failed screens by the React SDK. Everything sent passes through
 * sentryScrub.ts; the only identity attached is the account id.
 * No Session Replay (screen recording): this Capacitor SDK version doesn't offer it, and it keeps
 * customers' screens (addresses, names) out of Sentry.
 */
import * as Sentry from '@sentry/capacitor'
import * as SentryReact from '@sentry/react'
import { API_BASE_URL } from '../services/apiBase'
import { scrubBreadcrumb, scrubEvent } from './sentryScrub'

const DSN = (import.meta.env.VITE_SENTRY_DSN || '').trim()
let started = false

export function initMonitoring(): void {
  if (started || !DSN) return
  started = true
  const production = import.meta.env.PROD
  const apiOrigin = (() => { try { return new URL(API_BASE_URL).origin } catch { return null } })()
  Sentry.init(
    {
      dsn: DSN,
      release: `aid-app@${import.meta.env.VITE_APP_VERSION || 'dev'}`,
      environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || (production ? 'production' : 'development'),
      integrations: [
        Sentry.browserTracingIntegration(),
      ],
      // Every trace while developing; 10% in production.
      tracesSampleRate: production ? 0.1 : 1.0,
      // Link app requests to server traces — only our own API, never Supabase/Stripe/maps.
      tracePropagationTargets: apiOrigin ? [apiOrigin] : [],
      enableLogs: true,
      beforeSend: scrubEvent,
      beforeSendTransaction: scrubEvent,
      beforeBreadcrumb: scrubBreadcrumb,
    },
    SentryReact.init,
  )
}

/** Attach only the account id (never name/email/phone) so one person's errors can be grouped. */
export function setMonitoringUser(user: { id: string; role?: string } | null): void {
  if (!started) return
  Sentry.setUser(user ? { id: user.id } : null)
  Sentry.setTag('role', user?.role || 'signed_out')
}

