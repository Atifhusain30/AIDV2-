import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import DriverSettingsScreen from './DriverSettingsScreen'
import { useAuthStore } from '../../store/useAuthStore'
import { apiService } from '../../services/api'
import { signOut } from '../../auth/signOut'

vi.mock('../../auth/signOut', () => ({ signOut: vi.fn() }))

afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('driver settings', () => {
  it('shows the signed-in driver and their saved vehicle, and every row does something', () => {
    useAuthStore.setState({ user: { id: 'd1', role: 'driver', firstName: 'Sam', lastName: 'Lee', email: 'sam@example.com',
      vehicle: { make: 'Ford', model: 'F-550', year: 2021, color: 'White', plate: 'TOW-77', plateState: 'TX', equipmentType: 'flatbed' } } as never })
    const handlers = { onBack: vi.fn(), onOpenDocuments: vi.fn(), onOpenVehicle: vi.fn(), onOpenHelp: vi.fn(), onLogout: vi.fn() }
    render(<DriverSettingsScreen {...handlers} />)
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy()
    expect(screen.getByText('Sam Lee')).toBeTruthy()
    expect(screen.getByText('sam@example.com')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Documents/ }))
    fireEvent.click(screen.getByRole('button', { name: /Vehicle & equipment.*Ford F-550/ }))
    fireEvent.click(screen.getByRole('button', { name: /Help & Support/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    for (const handler of Object.values(handlers)) expect(handler).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: /Safety/ }))
    expect(screen.getByRole('dialog', { name: 'Safety' })).toBeTruthy()
  })

  const renderSettings = () => {
    useAuthStore.setState({ user: { id: 'd1', role: 'driver', firstName: 'Sam', lastName: 'Lee', email: 'sam@example.com' } as never })
    render(<DriverSettingsScreen onBack={vi.fn()} onOpenDocuments={vi.fn()} onOpenVehicle={vi.fn()} onOpenHelp={vi.fn()} onLogout={vi.fn()} />)
  }

  it('Legal lists Terms, Provider Agreement and Privacy Policy (opened outside the app)', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    renderSettings()
    fireEvent.click(screen.getByRole('button', { name: /Provider Agreement/ }))
    expect(open).toHaveBeenCalledWith('https://getaidapp.com/provider-agreement', '_blank', 'noopener,noreferrer')
    expect(screen.getByRole('button', { name: /Terms and Conditions/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Privacy Policy/ })).toBeTruthy()
  })

  it('drivers can delete their account in the app (App Store 5.1.1(v)); unsent earnings are flagged first', async () => {
    vi.spyOn(apiService, 'getDriverEarnings').mockResolvedValue({ success: true, data: { enabled: true, hasAccount: false, ready: false, payoutPercent: 80, pending: 63.2, paid: 0, thisWeek: 63.2, jobs: [] } })
    const del = vi.spyOn(apiService, 'deleteAccount').mockResolvedValue({ success: true })
    renderSettings()
    fireEvent.click(screen.getByRole('button', { name: 'Delete account' }))
    const sheet = screen.getByRole('alertdialog', { name: 'Permanently delete account?' })
    expect(sheet.textContent).toMatch(/Earnings already sent to your Stripe account stay there/)
    await waitFor(() => expect(sheet.textContent).toMatch(/\$63\.20 in earnings that haven't been sent yet/))
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account permanently' }))
    await waitFor(() => expect(del).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(signOut).toHaveBeenCalledWith('deleted'))
  })

  it('a failed deletion keeps the account and says why', async () => {
    vi.spyOn(apiService, 'getDriverEarnings').mockResolvedValue({ success: true, data: { enabled: true, hasAccount: true, ready: true, payoutPercent: 80, pending: 0, paid: 10, thisWeek: 0, jobs: [] } })
    vi.spyOn(apiService, 'deleteAccount').mockResolvedValue({ success: false, error: 'Network is offline.' })
    renderSettings()
    fireEvent.click(screen.getByRole('button', { name: 'Delete account' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account permanently' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Network is offline/)
    expect(screen.queryByText(/haven't been sent yet/)).toBeNull()
  })
})
