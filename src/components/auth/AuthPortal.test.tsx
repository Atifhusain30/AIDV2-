import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import AuthPortal from './AuthPortal'
import { useAuthStore } from '../../store/useAuthStore'
import { LEGAL_VERSION, PROVIDER_AGREEMENT_VERSION } from '../../lib/legal'

beforeEach(() => useAuthStore.setState({ isLoading: false, error: null, notice: null }))
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('sign in / sign up (first impression)', () => {
  it('labels every field and keeps one primary action', () => {
    render(<AuthPortal role="customer" onLoginSuccess={vi.fn()} onSwitchRole={vi.fn()} />)
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy()
    expect(screen.getByLabelText('Email')).toBeTruthy()
    expect(screen.getByLabelText('Password')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sign in' }).className).toContain('ui-btn--primary')
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect((screen.getByLabelText('Password') as HTMLInputElement).type).toBe('text')
  })

  it('switches to create account with name and phone fields', () => {
    render(<AuthPortal role="driver" onLoginSuccess={vi.fn()} onSwitchRole={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByRole('heading', { name: 'Earn on your schedule.' })).toBeTruthy()
    expect(screen.getByLabelText('First name')).toBeTruthy()
    expect(screen.getByLabelText('Phone')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Forgot password?' })).toBeNull()
  })

  it('after a sign-up that needs email confirmation, shows "Check your email" instead of the form', async () => {
    vi.spyOn(useAuthStore.getState(), 'customerRegister').mockImplementation(async () => {
      useAuthStore.setState({ notice: 'Check your email to confirm your account.' })
      return false
    })
    render(<AuthPortal role="customer" onLoginSuccess={vi.fn()} onSwitchRole={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } })
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '(214) 555-0100' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /18 or older/i }))
    fireEvent.submit(screen.getByRole('button', { name: 'Create account' }).closest('form')!)
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeTruthy()
    expect(screen.getByText('alex@example.com')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to sign in' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy())
  })

  it('Terms + 18+: sign-up cannot be submitted until the box is ticked; the ticked version is sent', async () => {
    const register = vi.spyOn(useAuthStore.getState(), 'driverRegister').mockResolvedValue(false)
    render(<AuthPortal role="driver" onLoginSuccess={vi.fn()} onSwitchRole={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    // Drivers also agree to the Provider Agreement.
    const box = screen.getByRole('checkbox', { name: /I'm 18 or older and I agree to AID's Terms and Conditions, Provider Agreement, and Privacy Policy/i }) as HTMLInputElement
    expect(box.checked).toBe(false)
    expect(screen.getByRole('link', { name: 'Provider Agreement' }).getAttribute('href')).toBe('https://getaidapp.com/provider-agreement')
    expect(screen.getByRole('link', { name: 'Terms and Conditions' }).getAttribute('href')).toBe('https://getaidapp.com/terms')
    expect(screen.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href')).toBe('https://getaidapp.com/privacy')
    const submit = screen.getByRole('button', { name: 'Create account' }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    fireEvent.submit(submit.closest('form')!)
    expect(register).not.toHaveBeenCalled()
    fireEvent.click(box)
    expect(submit.disabled).toBe(false)
    // B13: a number that can't be dialed is refused before anything is sent.
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '555-0100' } })
    fireEvent.submit(submit.closest('form')!)
    expect((await screen.findByRole('alert')).textContent).toMatch(/10-digit US mobile number/)
    expect(register).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '214.555.0100' } })
    fireEvent.submit(submit.closest('form')!)
    await waitFor(() => expect(register).toHaveBeenCalledWith('', '', '', '', '+12145550100', `${LEGAL_VERSION}+provider-${PROVIDER_AGREEMENT_VERSION}`))
  })

  it('customer sign-up agrees to Terms + Privacy only (no Provider Agreement)', () => {
    render(<AuthPortal role="customer" onLoginSuccess={vi.fn()} onSwitchRole={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByRole('checkbox', { name: /I agree to AID's Terms and Conditions and Privacy Policy/i })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Provider Agreement' })).toBeNull()
  })

  it('sign in has no consent box (existing accounts are asked on the agreement screen instead)', () => {
    render(<AuthPortal role="customer" onLoginSuccess={vi.fn()} onSwitchRole={vi.fn()} />)
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect((screen.getByRole('button', { name: 'Sign in' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('shows a sent reset link as a confirmation, and a sign-in error as an alert tied to the fields', () => {
    useAuthStore.setState({ notice: 'Check your email for a password reset link.' })
    const { unmount } = render(<AuthPortal role="customer" onLoginSuccess={vi.fn()} onSwitchRole={vi.fn()} />)
    expect(screen.getByRole('status').textContent).toMatch(/password reset link/)
    unmount()
    useAuthStore.setState({ notice: null, error: 'Wrong email or password.' })
    render(<AuthPortal role="customer" onLoginSuccess={vi.fn()} onSwitchRole={vi.fn()} />)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toMatch(/Wrong email or password/)
    expect(screen.getByLabelText('Email').getAttribute('aria-describedby')).toBe(alert.id)
  })
})
