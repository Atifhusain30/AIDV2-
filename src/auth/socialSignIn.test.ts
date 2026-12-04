import { describe, expect, it, vi } from 'vitest'

async function load(env: Record<string, string>) {
  vi.resetModules()
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value)
  return import('./socialSignIn')
}

describe('F8 sign-in providers', () => {
  it('shows only configured buttons: Apple first and only on iPhone; Google on iPhone needs its iOS client id', async () => {
    const none = await load({ VITE_GOOGLE_WEB_CLIENT_ID: '', VITE_GOOGLE_IOS_CLIENT_ID: '', VITE_APPLE_SIGN_IN: '' })
    expect(none.availableSocialProviders('ios')).toEqual([])
    const webOnly = await load({ VITE_GOOGLE_WEB_CLIENT_ID: 'web.apps.googleusercontent.com', VITE_GOOGLE_IOS_CLIENT_ID: '', VITE_APPLE_SIGN_IN: 'true' })
    expect(webOnly.availableSocialProviders('ios')).toEqual(['apple'])
    expect(webOnly.availableSocialProviders('web')).toEqual(['google'])
    const all = await load({ VITE_GOOGLE_WEB_CLIENT_ID: 'web.apps.googleusercontent.com', VITE_GOOGLE_IOS_CLIENT_ID: 'ios.apps.googleusercontent.com', VITE_APPLE_SIGN_IN: 'true' })
    expect(all.availableSocialProviders('ios')).toEqual(['apple', 'google'])
    vi.unstubAllEnvs()
  })

  it('nonce: random per attempt; the provider gets its SHA-256 (hex), Supabase the raw value', async () => {
    const { randomNonce, sha256Hex } = await load({})
    const a = randomNonce()
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(randomNonce()).not.toBe(a)
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  it('closing the Apple / Google sheet counts as a cancel, not an error', async () => {
    const { isCancellation } = await load({})
    expect(isCancellation(new Error('The user canceled the sign-in flow.'))).toBe(true)
    expect(isCancellation({ code: '1001' })).toBe(true)
    expect(isCancellation(new Error('Network error'))).toBe(false)
  })
})
