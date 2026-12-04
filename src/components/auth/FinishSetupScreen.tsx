/**
 * F8: one screen after the first Google / Apple sign-in. Collects what AID needs that Apple / Google
 * don't share: customer or driver, name (prefilled when shared), a dialable mobile number, and the
 * 18+ / Terms agreement. The server (POST /api/me/finish-setup) re-checks all of it and allows it once.
 */
import { useId, useState } from 'react'
import { AlertCircle, Car, Truck } from 'lucide-react'
import AidBrand from '../brand/AidBrand'
import Button from '../ui/Button'
import LegalConsentCheckbox from '../legal/LegalConsentCheckbox'
import { useAuthStore } from '../../store/useAuthStore'
import { apiService } from '../../services/api'
import { signOut } from '../../auth/signOut'
import { profileToUser } from '../../auth/serverProfile'
import { legalVersionFor, PROVIDER_AGREEMENT_URL } from '../../lib/legal'
import { normalizeUsPhone, PHONE_ERROR } from '../../lib/phone'

type Role = 'customer' | 'driver'

export default function FinishSetupScreen() {
  const user = useAuthStore((state) => state.user)
  const hint = useAuthStore((state) => state.setupHint)
  const [role, setRole] = useState<Role>(hint?.role || (user?.role === 'driver' ? 'driver' : 'customer'))
  const [firstName, setFirstName] = useState(hint?.firstName || '')
  const [lastName, setLastName] = useState(hint?.lastName || '')
  const [phone, setPhone] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ids = { first: useId(), last: useId(), phone: useId(), error: useId(), roleLabel: useId() }

  const submit = async () => {
    if (saving || !agreed) return
    if (!firstName.trim()) { setError('Enter your first name.'); return }
    const dialable = normalizeUsPhone(phone)
    if (!dialable) { setError(PHONE_ERROR); return }
    setSaving(true)
    setError(null)
    const result = await apiService.finishSetup({ role, firstName: firstName.trim(), lastName: lastName.trim(), phone: dialable, version: legalVersionFor(role) })
    setSaving(false)
    if (!result.success || !result.data) { setError(result.error || "Couldn't finish setting up. Check your connection and try again."); return }
    // The server's answer is the account from now on (role included) — the app opens the right side.
    useAuthStore.setState({ user: profileToUser(result.data), setupHint: null })
  }

  const option = (value: Role, title: string, body: string, Icon: typeof Car) => (
    <label className={`setup-role${role === value ? ' is-selected' : ''}`}>
      <input type="radio" name="setup-role" value={value} checked={role === value} onChange={() => setRole(value)} />
      <span className="setup-role__icon" aria-hidden="true"><Icon size={20} /></span>
      <span className="setup-role__text"><strong>{title}</strong><small>{body}</small></span>
    </label>
  )

  return (
    <main className="auth safe-top safe-bottom">
      <section className="auth__inner">
        <header className="auth__top"><AidBrand compact /></header>
        <div className="auth__intro">
          <h1>Finish setting up</h1>
          <p>{user?.email ? `Signed in as ${user.email}. ` : ''}A few details so drivers and customers can reach each other during a job.</p>
        </div>

        <form className="auth__form" noValidate onSubmit={(event) => { event.preventDefault(); void submit() }}>
          <fieldset className="setup-roles" aria-labelledby={ids.roleLabel}>
            <legend id={ids.roleLabel} className="setup-roles__legend">I want to</legend>
            {option('customer', 'Get roadside help', 'Request a tow, jump start, tire change and more', Car)}
            {option('driver', 'Drive and earn', 'Accept roadside jobs near you (verification required)', Truck)}
          </fieldset>

          <div className="auth__split">
            <div className="ui-field">
              <label htmlFor={ids.first}>First name</label>
              <input id={ids.first} className="ui-input auth__input" autoComplete="given-name" value={firstName} onChange={(event) => setFirstName(event.target.value)} />
            </div>
            <div className="ui-field">
              <label htmlFor={ids.last}>Last name</label>
              <input id={ids.last} className="ui-input auth__input" autoComplete="family-name" value={lastName} onChange={(event) => setLastName(event.target.value)} />
            </div>
          </div>
          <div className="ui-field">
            <label htmlFor={ids.phone}>Mobile number</label>
            <input id={ids.phone} className="ui-input auth__input" type="tel" inputMode="tel" autoComplete="tel" placeholder="(214) 555-0100"
              value={phone} onChange={(event) => setPhone(event.target.value)}
              aria-invalid={error === PHONE_ERROR || undefined} aria-describedby={error ? ids.error : undefined} />
          </div>

          <LegalConsentCheckbox checked={agreed} onChange={setAgreed} providerAgreementUrl={role === 'driver' ? PROVIDER_AGREEMENT_URL : undefined} />
          {error && <p id={ids.error} className="ui-alert ui-alert--danger auth__message" role="alert"><AlertCircle size={16} aria-hidden="true" /> <span>{error}</span></p>}
          <Button type="submit" block size="lg" disabled={!agreed} loading={saving} loadingLabel="Saving…">Continue</Button>
        </form>

        <footer className="auth__footer">
          <button type="button" className="auth__switch" onClick={() => void signOut('user')}>Cancel — sign out</button>
        </footer>
      </section>
    </main>
  )
}
