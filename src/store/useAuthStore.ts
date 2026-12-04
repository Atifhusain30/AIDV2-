/**
 * Unified authentication state for customer, driver, and local guest entry.
 * Managed sessions are persisted by Supabase through native Keychain/Keystore storage;
 * raw access tokens are intentionally kept out of Zustand persistence.
 */

import { create } from 'zustand'
import type { Customer, Driver, AuthState, UserRole } from '../types'
import { managedAuth, clearStoredSession } from '../auth/supabase'
import { clearSessionIfFreshInstall } from '../auth/freshInstall'
import type { AuthPayload, SetupHint } from '../auth/authService'
import { getSocialCredential, type SocialProvider } from '../auth/socialSignIn'
import { claimDeviceFor, resetUserState, signOut } from '../auth/signOut'
import { removeLegacyKeys, wipeLocalUserData } from '../auth/deviceData'
import { useAppStore } from './useAppStore'

interface AuthStore extends AuthState {
  isLoading: boolean
  error: string | null
  notice: string | null

  customerLogin: (email: string, password: string) => Promise<boolean>
  customerRegister: (email: string, password: string, firstName: string, lastName: string, phone: string, acceptedLegalVersion?: string) => Promise<boolean>
  driverLogin: (email: string, password: string) => Promise<boolean>
  driverRegister: (email: string, password: string, firstName: string, lastName: string, phone: string, acceptedLegalVersion?: string) => Promise<boolean>
  /** F8: Continue with Apple / Google from the customer or driver sign-in screen. */
  socialLogin: (role: 'customer' | 'driver', provider: SocialProvider) => Promise<boolean>
  /** F8: prefill for “Finish setting up” (which app they came from, name from Apple / Google). */
  setupHint: SetupHint | null
  requestPasswordReset: (email: string) => Promise<boolean>
  continueAsGuest: () => boolean
  restoreSession: () => Promise<void>
  logout: () => void
  clearError: () => void
  updateUser: (updates: Partial<Customer | Driver>) => void

  isCustomer: () => boolean
  isDriver: () => boolean
  getUserRole: () => UserRole | null
}

// Remove credentials persisted by the previous prototype implementation.
removeLegacyKeys()

/**
 * E6: a confirmed session (user and role from the AID server). Data saved on this phone for any other
 * account is wiped before the first screen opens.
 */
function signedIn(payload: AuthPayload) {
  claimDeviceFor(payload.user)
  return { isAuthenticated: true, user: payload.user, token: payload.token, isLoading: false, error: null, setupHint: payload.setup ?? null }
}

export const useAuthStore = create<AuthStore>()((set, get) => ({
  isAuthenticated: false,
  user: null,
  token: null,
  isLoading: false,
  error: null,
  notice: null,
  setupHint: null,

  socialLogin: async (role, provider) => {
    set({ isLoading: true, error: null, notice: null })
    try {
      const credential = await getSocialCredential(provider)
      if (!credential) { set({ isLoading: false }); return false } // closed the Apple / Google sheet
      const result = await managedAuth.socialSignIn(role, credential)
      if (result.success && result.data) {
        set(signedIn(result.data))
        return true
      }
      set({ isLoading: false, error: result.error || 'Sign-in failed' })
    } catch {
      const name = provider === 'apple' ? 'Apple' : 'Google'
      set({ isLoading: false, error: `Couldn't sign in with ${name}. Check your connection and try again, or use email.` })
    }
    return false
  },

  customerLogin: async (email, password) => {
    set({ isLoading: true, error: null, notice: null })
    const result = await managedAuth.signIn('customer', email, password)

    if (result.success && result.data) {
      set(signedIn(result.data))
      return true
    }

    set({ isLoading: false, error: result.error || 'Login failed' })
    return false
  },

  customerRegister: async (email, password, firstName, lastName, phone, acceptedLegalVersion) => {
    set({ isLoading: true, error: null, notice: null })
    const result = await managedAuth.register('customer', { email, password, firstName, lastName, phone, acceptedLegalVersion })

    if (result.success && result.data) {
      set(signedIn(result.data))
      return true
    }

    if (result.success && result.message) {
      set({ isLoading: false, notice: result.message })
      return false
    }

    set({ isLoading: false, error: result.error || 'Registration failed' })
    return false
  },

  driverLogin: async (email, password) => {
    set({ isLoading: true, error: null, notice: null })
    const result = await managedAuth.signIn('driver', email, password)

    if (result.success && result.data) {
      set(signedIn(result.data))
      return true
    }

    set({ isLoading: false, error: result.error || 'Login failed' })
    return false
  },

  driverRegister: async (email, password, firstName, lastName, phone, acceptedLegalVersion) => {
    set({ isLoading: true, error: null, notice: null })
    const result = await managedAuth.register('driver', { email, password, firstName, lastName, phone, acceptedLegalVersion })

    if (result.success && result.data) {
      set(signedIn(result.data))
      return true
    }

    if (result.success && result.message) {
      set({ isLoading: false, notice: result.message })
      return false
    }

    set({ isLoading: false, error: result.error || 'Registration failed' })
    return false
  },

  requestPasswordReset: async (email) => {
    set({ isLoading: true, error: null, notice: null })
    const result = await managedAuth.requestPasswordReset(email)
    if (result.success) {
      set({ isLoading: false, notice: result.message || 'Check your email for a password reset link.' })
      return true
    }
    set({ isLoading: false, error: result.error || 'Unable to send password reset email.' })
    return false
  },

  continueAsGuest: () => {
    const guestId = globalThis.crypto?.randomUUID?.() || `${Date.now()}`
    const guest: Customer = {
      id: `guest_${guestId}`,
      email: '',
      phone: '',
      firstName: 'Guest',
      lastName: '',
      role: 'customer',
      createdAt: new Date(),
      savedAddresses: [],
      vehicles: [],
      paymentMethods: [],
    }

    claimDeviceFor(guest)
    set({
      isAuthenticated: true,
      user: guest,
      token: null,
      isLoading: false,
      error: null,
      notice: null,
    })
    return true
  },

  restoreSession: async () => {
    // E12: a reinstall must not open the previous account (the Keychain outlives the app).
    await clearSessionIfFreshInstall({ clearSession: clearStoredSession })
    const result = await managedAuth.restore()
    if (result.success && result.data) {
      set(signedIn(result.data))
      return
    }

    if (!result.success) {
      // Server not reachable: open nothing (the role is unconfirmed); the saved session stays for a retry.
      set({ error: result.error || 'Unable to restore your session.' })
      return
    }
    // No valid session: anything still saved from the last account goes.
    if (useAppStore.getState().ownerId) {
      resetUserState()
      wipeLocalUserData({ keepSession: true })
    }
  },

  // E6: full sign-out (session, GPS, live updates, every store and saved key) — src/auth/signOut.ts.
  logout: () => { void signOut('user') },

  clearError: () => set({ error: null, notice: null }),

  updateUser: (updates) => {
    const { user } = get()
    if (user) set({ user: { ...user, ...updates } as Customer | Driver })
  },

  isCustomer: () => get().user?.role === 'customer',
  isDriver: () => get().user?.role === 'driver',
  getUserRole: () => get().user?.role || null,
}))

export default useAuthStore
