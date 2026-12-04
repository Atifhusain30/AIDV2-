import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import FinishSetupScreen from './FinishSetupScreen'
import { useAuthStore } from '../../store/useAuthStore'
import { apiService } from '../../services/api'
import { LEGAL_VERSION, PROVIDER_AGREEMENT_VERSION } from '../../lib/legal'

beforeEach(() => {
  useAuthStore.setState({
    isAuthenticated: true,
    user: { id: 'g-1', role: 'customer', email: 'sam@gmail.com', phone: '', firstName: '', lastName: '', createdAt: new Date(), needsSetup: true, savedAddresses: [], vehicles: [], paymentMethods: [] } as never,
    setupHint: { role: 'driver', firstName: 'Sam', lastName: 'Lee' },
  })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('F8 Finish setting up', () => {
  it('prefills from Apple / Google and the app they came from; needs a dialable phone and the Terms tick', async () => {
    const finish = vi.spyOn(apiService, 'finishSetup').mockResolvedValue({ success: true, data: {
      id: 'g-1', role: 'driver', status: 'active', email: 'sam@gmail.com', firstName: 'Sam', lastName: 'Lee', phone: '+12145550123', createdAt: '2026-12-04T00:00:00Z', needsSetup: false,
    } } as never)
    render(<FinishSetupScreen />)
    expect(screen.getByRole('heading', { name: 'Finish setting up' })).toBeTruthy()
    expect((screen.getByRole('radio', { name: /drive and earn/i }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText('First name') as HTMLInputElement).value).toBe('Sam')
    const submit = screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    expect(screen.getByRole('link', { name: 'Provider Agreement' })).toBeTruthy()
    fireEvent.click(screen.getByRole('checkbox', { name: /18 or older/i }))
    fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '555-0123' } })
    fireEvent.click(submit)
    expect((await screen.findByRole('alert')).textContent).toMatch(/10-digit US mobile number/)
    expect(finish).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '(214) 555-0123' } })
    fireEvent.click(submit)
    await waitFor(() => expect(finish).toHaveBeenCalledWith({ role: 'driver', firstName: 'Sam', lastName: 'Lee', phone: '+12145550123', version: `${LEGAL_VERSION}+provider-${PROVIDER_AGREEMENT_VERSION}` }))
    await waitFor(() => expect(useAuthStore.getState().user?.role).toBe('driver'))
    expect(useAuthStore.getState().user?.needsSetup).toBeUndefined()
    expect(useAuthStore.getState().setupHint).toBeNull()
  })

  it('switching to customer drops the Provider Agreement and sends the customer Terms version', async () => {
    const finish = vi.spyOn(apiService, 'finishSetup').mockResolvedValue({ success: false, error: 'This account is already set up.' } as never)
    render(<FinishSetupScreen />)
    fireEvent.click(screen.getByRole('radio', { name: /get roadside help/i }))
    expect(screen.queryByRole('link', { name: 'Provider Agreement' })).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: /18 or older/i }))
    fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '2145550123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(finish).toHaveBeenCalledWith(expect.objectContaining({ role: 'customer', version: LEGAL_VERSION })))
    expect((await screen.findByRole('alert')).textContent).toMatch(/already set up/)
  })
})
