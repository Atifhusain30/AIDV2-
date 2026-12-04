import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import LegalConsentGate from './LegalConsentGate'
import { useAuthStore } from '../../store/useAuthStore'
import { apiService } from '../../services/api'
import { readSignupMetadata } from '../../auth/signupMetadata'
import { signOut } from '../../auth/signOut'
import type { LegalStatus } from '../../lib/legal'

vi.mock('../../services/api', () => ({ apiService: { acceptLegal: vi.fn(), getProfile: vi.fn() } }))
vi.mock('../../auth/signupMetadata', () => ({ readSignupMetadata: vi.fn() }))
vi.mock('../../auth/signOut', () => ({ signOut: vi.fn() }))

const NEEDS: LegalStatus = {
  currentVersion: '2026-12-04', acceptedVersion: null, acceptedAt: null, needsAcceptance: true,
  termsUrl: 'https://getaidapp.com/terms', privacyUrl: 'https://getaidapp.com/privacy',
}
const DONE: LegalStatus = { ...NEEDS, acceptedVersion: '2026-12-04', acceptedAt: '2026-12-04T06:00:00Z', needsAcceptance: false }
const user = { id: 'u1', role: 'customer', email: 'a@b.c', phone: '', firstName: 'Casey', lastName: 'C', createdAt: new Date(), legal: NEEDS }

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.setState({ isAuthenticated: true, user: user as never })
  vi.mocked(readSignupMetadata).mockResolvedValue({ role: 'customer' })
  vi.mocked(apiService.acceptLegal).mockResolvedValue({ success: true, data: { legal: DONE } as never })
})
afterEach(cleanup)

describe('Terms + Privacy agreement screen', () => {
  it('ticked on the sign-up form for this version → recorded on the server without asking again', async () => {
    vi.mocked(readSignupMetadata).mockResolvedValue({ legal_version: '2026-12-04', age_confirmed: true })
    render(<LegalConsentGate legal={NEEDS} />)
    await waitFor(() => expect(apiService.acceptLegal).toHaveBeenCalledWith('2026-12-04'))
    expect(useAuthStore.getState().user?.legal?.needsAcceptance).toBe(false)
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('no sign-up tick (older account): read, tick, agree — the server records it', async () => {
    render(<LegalConsentGate legal={NEEDS} />)
    expect(await screen.findByRole('heading', { name: 'Before you continue' })).toBeTruthy()
    expect(apiService.acceptLegal).not.toHaveBeenCalled()
    const agree = screen.getByRole('button', { name: 'Agree and continue' }) as HTMLButtonElement
    expect(agree.disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: /18 or older/i }))
    fireEvent.click(agree)
    await waitFor(() => expect(apiService.acceptLegal).toHaveBeenCalledWith('2026-12-04'))
    expect(useAuthStore.getState().user?.legal).toEqual(DONE)
  })

  it('documents updated since the last acceptance: says so, and a stale sign-up tick is not reused', async () => {
    vi.mocked(readSignupMetadata).mockResolvedValue({ legal_version: '2026-12-04', age_confirmed: true })
    const changed = { ...NEEDS, currentVersion: '2027-03-01', acceptedVersion: '2026-12-04' }
    render(<LegalConsentGate legal={changed} />)
    expect(await screen.findByRole('heading', { name: "We've updated our terms" })).toBeTruthy()
    expect(apiService.acceptLegal).not.toHaveBeenCalled()
  })

  it('opens the published Terms and Privacy Policy outside the app', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    render(<LegalConsentGate legal={NEEDS} />)
    fireEvent.click(await screen.findByRole('button', { name: /Terms and Conditions/ }))
    fireEvent.click(screen.getByRole('button', { name: /Privacy Policy/ }))
    expect(open).toHaveBeenNthCalledWith(1, 'https://getaidapp.com/terms', '_blank', 'noopener,noreferrer')
    expect(open).toHaveBeenNthCalledWith(2, 'https://getaidapp.com/privacy', '_blank', 'noopener,noreferrer')
    open.mockRestore()
  })

  it('a failed save stays on the screen with the reason; a version change mid-way reloads it', async () => {
    vi.mocked(apiService.acceptLegal).mockResolvedValue({ success: false, error: 'The Terms or Privacy Policy were just updated.', code: 'legal_version_outdated' })
    vi.mocked(apiService.getProfile).mockResolvedValue({ success: true, data: { legal: { ...NEEDS, currentVersion: '2027-03-01' } } as never })
    render(<LegalConsentGate legal={NEEDS} />)
    fireEvent.click(await screen.findByRole('checkbox', { name: /18 or older/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Agree and continue' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toMatch(/just updated/)
    expect(useAuthStore.getState().user?.legal?.currentVersion).toBe('2027-03-01')
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
  })

  it('drivers also see and agree to the Provider Agreement', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const driverLegal = { ...NEEDS, currentVersion: '2026-12-04+provider-2026-12-04', providerAgreementUrl: 'https://getaidapp.com/provider-agreement' }
    render(<LegalConsentGate legal={driverLegal} />)
    fireEvent.click(await screen.findByRole('button', { name: /Provider Agreement/ }))
    expect(open).toHaveBeenCalledWith('https://getaidapp.com/provider-agreement', '_blank', 'noopener,noreferrer')
    fireEvent.click(screen.getByRole('checkbox', { name: /Terms and Conditions, Provider Agreement, and Privacy Policy/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Agree and continue' }))
    await waitFor(() => expect(apiService.acceptLegal).toHaveBeenCalledWith('2026-12-04+provider-2026-12-04'))
    open.mockRestore()
  })

  it('“Not now” signs out instead of letting the app open', async () => {
    render(<LegalConsentGate legal={NEEDS} />)
    fireEvent.click(await screen.findByRole('button', { name: /sign out/i }))
    expect(signOut).toHaveBeenCalledWith('user')
  })
})
