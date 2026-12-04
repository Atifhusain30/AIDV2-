/**
 * B13: change the mobile number the other person calls during a job. Checked here and on the server
 * (PATCH /api/me), saved as +1XXXXXXXXXX, shown as (214) 555-0100.
 */
import { useId, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import BottomSheet from '../ui/BottomSheet'
import Button from '../ui/Button'
import { apiService } from '../../services/api'
import { useAuthStore } from '../../store/useAuthStore'
import { formatUsPhone, normalizeUsPhone, PHONE_ERROR } from '../../lib/phone'

export default function PhoneNumberSheet({ onClose, onSaved }: { onClose: () => void; onSaved?: (message: string) => void }) {
  const user = useAuthStore((state) => state.user)
  const updateUser = useAuthStore((state) => state.updateUser)
  const [value, setValue] = useState(formatUsPhone(user?.phone))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const inputId = useId()
  const errorId = useId()
  const helpId = useId()

  const save = async () => {
    const phone = normalizeUsPhone(value)
    if (!phone) { setError(PHONE_ERROR); return }
    setSaving(true)
    setError(null)
    const result = await apiService.updateProfile({ phone })
    setSaving(false)
    if (!result.success) { setError(result.error || "Couldn't save your number. Try again."); return }
    updateUser({ phone })
    onSaved?.('Phone number saved')
    onClose()
  }

  return (
    <BottomSheet title="Phone number" onClose={onClose} dismissible={!saving}
      footer={(
        <>
          {error && <p id={errorId} role="alert" className="ui-alert ui-alert--danger"><AlertCircle size={16} aria-hidden="true" /> {error}</p>}
          <Button block size="lg" loading={saving} loadingLabel="Saving…" onClick={() => void save()}>Save</Button>
        </>
      )}>
      <form className="ui-field" onSubmit={(event) => { event.preventDefault(); void save() }}>
        <label htmlFor={inputId}>Mobile number</label>
        <input id={inputId} className="ui-input" type="tel" inputMode="tel" autoComplete="tel" placeholder="(214) 555-0100"
          value={value} onChange={(event) => setValue(event.target.value)}
          aria-invalid={error ? true : undefined} aria-describedby={error ? `${helpId} ${errorId}` : helpId} />
        <p id={helpId} className="sheet-text">During an active job, your driver or customer can call this number. It's hidden once the job ends.</p>
      </form>
    </BottomSheet>
  )
}
