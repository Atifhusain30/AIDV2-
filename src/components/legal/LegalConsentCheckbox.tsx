/**
 * The one consent control (sign-up form and the agreement screen): a real checkbox with a 44 pt
 * target, and links to the published Terms and Privacy Policy that open outside the app.
 */
import { useId } from 'react'
import { PRIVACY_URL, TERMS_URL } from '../../lib/legal'

interface Props {
  checked: boolean
  onChange: (checked: boolean) => void
}

export default function LegalConsentCheckbox({ checked, onChange }: Props) {
  const id = useId()
  return (
    <div className="legal-consent">
      <input id={id} type="checkbox" className="legal-consent__box" checked={checked} onChange={(event) => onChange(event.target.checked)} required />
      <label htmlFor={id} className="legal-consent__text">
        I'm 18 or older and I agree to AID's{' '}
        <a href={TERMS_URL} target="_blank" rel="noopener noreferrer">Terms and Conditions</a> and{' '}
        <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">Privacy Policy</a>.
      </label>
    </div>
  )
}
