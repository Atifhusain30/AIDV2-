/**
 * Terms + Privacy Policy acceptance (server/legal.js owns the rules and records acceptance).
 * LEGAL_VERSION mirrors the server's value; a test keeps them equal. When the server's version
 * changes, GET /api/me reports needsAcceptance and the app asks again (Terms §40).
 */
export const LEGAL_VERSION = '2026-12-04'
export const TERMS_URL = 'https://getaidapp.com/terms'
export const PRIVACY_URL = 'https://getaidapp.com/privacy'
export const SUPPORT_URL = 'https://getaidapp.com/support'
/** Drivers also accept the Provider Agreement (mirrors server/legal.js). */
export const PROVIDER_AGREEMENT_VERSION = '2026-12-04'
export const PROVIDER_AGREEMENT_URL = 'https://getaidapp.com/provider-agreement'

/** The document set a role accepts at sign-up (server/legal.js currentVersionFor). */
export function legalVersionFor(role: 'customer' | 'driver'): string {
  return role === 'driver' ? `${LEGAL_VERSION}+provider-${PROVIDER_AGREEMENT_VERSION}` : LEGAL_VERSION
}

export interface LegalStatus {
  currentVersion: string
  acceptedVersion: string | null
  acceptedAt: string | null
  needsAcceptance: boolean
  termsUrl: string
  privacyUrl: string
  /** Drivers only. */
  providerAgreementUrl?: string
}

export function isLegalStatus(value: unknown): value is LegalStatus {
  const status = value as LegalStatus | null
  return Boolean(status) && typeof status!.currentVersion === 'string' && typeof status!.needsAcceptance === 'boolean'
}

/** Sign-up metadata saying this person ticked “I'm 18+ and agree” for `version` (Supabase user_metadata). */
export function signupConsented(metadata: Record<string, unknown> | null | undefined, version: string): boolean {
  return Boolean(metadata) && metadata!.legal_version === version && metadata!.age_confirmed === true
}

/** Opens a web page outside the app (Safari / Chrome on phones, a new tab on the web). */
export function openExternal(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer')
}
