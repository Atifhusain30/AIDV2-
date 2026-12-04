/**
 * F8: "Continue with Apple / Google". The phone shows the official Apple or Google sign-in sheet
 * (Google refuses sign-in inside an app's own web view), which returns an ID token. Supabase checks
 * that token (signInWithIdToken) and starts the session — the AID server still decides everything
 * else from GET /api/me.
 *
 * Replay protection: a fresh random nonce per attempt. Apple/Google receive its SHA-256 hash and put
 * it in the ID token; Supabase receives the raw value and checks the hash matches.
 *
 * Each button only appears when configured (VITE_ env, see .env.example). Facebook is not included
 * (capacitor.config.ts excludes its SDK entirely).
 */
import { Capacitor } from '@capacitor/core'

export type SocialProvider = 'apple' | 'google'

export interface SocialCredential {
  provider: SocialProvider
  idToken: string
  /** Raw nonce — Supabase hashes it and compares with the token's nonce claim. */
  nonce: string
  givenName: string | null
  familyName: string | null
}

const GOOGLE_WEB_CLIENT_ID = (import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID || '').trim()
const GOOGLE_IOS_CLIENT_ID = (import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID || '').trim()
const APPLE_ENABLED = import.meta.env.VITE_APPLE_SIGN_IN === 'true'

/** Apple first (App Store rule 4.8 / Apple's design guidance), then Google. */
export function availableSocialProviders(platform: string = Capacitor.getPlatform()): SocialProvider[] {
  const providers: SocialProvider[] = []
  if (APPLE_ENABLED && platform === 'ios') providers.push('apple')
  if (GOOGLE_WEB_CLIENT_ID && (platform !== 'ios' || GOOGLE_IOS_CLIENT_ID)) providers.push('google')
  return providers
}

export function randomNonce(bytes = 32): string {
  const values = new Uint8Array(bytes)
  crypto.getRandomValues(values)
  return Array.from(values, (value) => value.toString(16).padStart(2, '0')).join('')
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('')
}

/** The person closed the Apple / Google sheet — not an error worth showing. */
export function isCancellation(error: unknown): boolean {
  const text = `${(error as { code?: unknown })?.code ?? ''} ${error instanceof Error ? error.message : String(error)}`.toLowerCase()
  return /cancel|1001|12501|user closed|popup_closed|dismiss/.test(text)
}

type SocialLoginPlugin = typeof import('@capgo/capacitor-social-login').SocialLogin
let plugin: Promise<SocialLoginPlugin> | null = null

function loadPlugin(): Promise<SocialLoginPlugin> {
  plugin ??= import('@capgo/capacitor-social-login').then(async ({ SocialLogin }) => {
    await SocialLogin.initialize({
      ...(GOOGLE_WEB_CLIENT_ID ? {
        google: {
          webClientId: GOOGLE_WEB_CLIENT_ID,
          ...(GOOGLE_IOS_CLIENT_ID ? { iOSClientId: GOOGLE_IOS_CLIENT_ID, iOSServerClientId: GOOGLE_WEB_CLIENT_ID } : {}),
          mode: 'online' as const,
        },
      } : {}),
      // On iOS the clientId only names the provider; Apple uses the app's own bundle id.
      ...(APPLE_ENABLED ? { apple: { clientId: 'com.aid.roadside' } } : {}),
    })
    return SocialLogin
  }).catch((error) => { plugin = null; throw error })
  return plugin
}

/** Opens the Apple / Google sheet. Returns null when the person cancels. */
export async function getSocialCredential(provider: SocialProvider): Promise<SocialCredential | null> {
  const SocialLogin = await loadPlugin()
  const nonce = randomNonce()
  const hashed = await sha256Hex(nonce)
  try {
    if (provider === 'google') {
      const { result } = await SocialLogin.login({ provider: 'google', options: { scopes: ['email', 'profile'], nonce: hashed, forcePrompt: true } })
      const online = result as { idToken?: string | null; profile?: { givenName?: string | null; familyName?: string | null } }
      if (!online.idToken) throw new Error('Google did not return a sign-in token.')
      return { provider, idToken: online.idToken, nonce, givenName: online.profile?.givenName ?? null, familyName: online.profile?.familyName ?? null }
    }
    const { result } = await SocialLogin.login({ provider: 'apple', options: { scopes: ['email', 'name'], nonce: hashed } })
    if (!result.idToken) throw new Error('Apple did not return a sign-in token.')
    // Apple shares the name only the very first time someone signs in to the app.
    return { provider, idToken: result.idToken, nonce, givenName: result.profile?.givenName ?? null, familyName: result.profile?.familyName ?? null }
  } catch (error) {
    if (isCancellation(error)) return null
    throw error
  }
}
