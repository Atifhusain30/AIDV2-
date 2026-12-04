import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import PhoneNumberSheet from './PhoneNumberSheet'
import { useAuthStore } from '../../store/useAuthStore'
import { apiService } from '../../services/api'

beforeEach(() => {
  useAuthStore.setState({ isAuthenticated: true, user: { id: 'u1', role: 'customer', email: 'a@b.c', phone: '+12145550100', firstName: 'A', lastName: 'B', createdAt: new Date() } as never })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('Phone number (B13)', () => {
  it('shows the saved number the familiar way, refuses one that cannot be dialed, saves +1 format', async () => {
    const update = vi.spyOn(apiService, 'updateProfile').mockResolvedValue({ success: true } as never)
    const onClose = vi.fn()
    render(<PhoneNumberSheet onClose={onClose} />)
    const input = screen.getByLabelText('Mobile number') as HTMLInputElement
    expect(input.value).toBe('(214) 555-0100')
    fireEvent.change(input, { target: { value: '555-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/10-digit US mobile number/)
    expect(update).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: '(469) 555-0188' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith({ phone: '+14695550188' }))
    expect(useAuthStore.getState().user?.phone).toBe('+14695550188')
    expect(onClose).toHaveBeenCalled()
  })

  it('a server refusal stays on the sheet with the reason', async () => {
    vi.spyOn(apiService, 'updateProfile').mockResolvedValue({ success: false, error: 'Network is offline.' } as never)
    render(<PhoneNumberSheet onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/offline/)
    expect(useAuthStore.getState().user?.phone).toBe('+12145550100')
  })
})
