/**
 * Terms + Privacy agreement before the app opens (Terms opening paragraph, §4 age 18+, §40 changes).
 * Shown when the server says this account hasn't accepted the current version:
 * - just signed up with the box ticked → recorded silently (no second ask);
 * - otherwise (older accounts, or the documents changed) → one screen: read, tick, agree.
 * Acceptance is recorded by the server (POST /api/me/legal-acceptance), never only on the phone.
 */
import { useEffect, useRef, useState } from 'react'
import { AlertCircle, ExternalLink, FileSignature, FileText, ShieldCheck } from 'lucide-react'
import AidBrand from '../brand/AidBrand'
import Button from '../ui/Button'
import { List, ListRow } from '../ui/ListRow'
import { useAuthStore } from '../../store/useAuthStore'
import { apiService } from '../../services/api'
import { readSignupMetadata } from '../../auth/signupMetadata'
import { signOut } from '../../auth/signOut'
import { isLegalStatus, openExternal, signupConsented, type LegalStatus } from '../../lib/legal'
import LegalConsentCheckbox from './LegalConsentCheckbox'

export default function LegalConsentGate({ legal }: { legal: LegalStatus }) {
  const updateUser = useAuthStore((state) => state.updateUser)
  const [checking, setChecking] = useState(true)
  const [agreed, setAgreed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)
  const updated = Boolean(legal.acceptedVersion)

  const record = async (): Promise<boolean> => {
    const result = await apiService.acceptLegal(legal.currentVersion)
    if (result.success && result.data && isLegalStatus(result.data.legal)) {
      updateUser({ legal: result.data.legal })
      return true
    }
    if (result.code === 'legal_version_outdated') {
      // The documents changed while this screen was open: show the newest version.
      const latest = await apiService.getProfile()
      if (latest.success && latest.data && isLegalStatus(latest.data.legal)) updateUser({ legal: latest.data.legal })
      setAgreed(false)
    }
    setError(result.error || "Couldn't save your agreement. Check your connection and try again.")
    return false
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    void (async () => {
      // Ticked on the sign-up form for this exact version → record it without asking twice.
      if (!updated && signupConsented(await readSignupMetadata(), legal.currentVersion)) {
        if (await record()) return
        setError(null)
      }
      setChecking(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per screen
  }, [])

  const submit = async () => {
    if (!agreed || saving) return
    setSaving(true)
    setError(null)
    await record()
    setSaving(false)
  }

  if (checking) {
    return (
      <main className="auth safe-top safe-bottom" aria-busy="true">
        <section className="auth__inner"><header className="auth__top"><AidBrand compact /></header>
          <p className="auth__muted" role="status">Setting up your account…</p>
        </section>
      </main>
    )
  }

  return (
    <main className="auth safe-top safe-bottom legal-gate">
      <section className="auth__inner">
        <header className="auth__top"><AidBrand compact /></header>
        <div className="auth__intro">
          <h1>{updated ? "We've updated our terms" : 'Before you continue'}</h1>
          <p>{legal.providerAgreementUrl
            ? 'As an independent provider on AID, please review and agree to our Terms and Conditions, Provider Agreement and Privacy Policy.'
            : updated
              ? 'Please review the updated Terms and Conditions and Privacy Policy. You need to agree to keep using AID.'
              : 'AID connects you with independent roadside providers. Please review and agree to our Terms and Conditions and Privacy Policy.'}</p>
        </div>

        <List>
          <ListRow icon={<FileText size={19} />} title="Terms and Conditions" subtitle="Opens getaidapp.com"
            trailing={<ExternalLink size={16} aria-hidden="true" />} chevron={false} onClick={() => openExternal(legal.termsUrl)} />
          {legal.providerAgreementUrl && (
            <ListRow icon={<FileSignature size={19} />} title="Provider Agreement" subtitle="For drivers · opens getaidapp.com"
              trailing={<ExternalLink size={16} aria-hidden="true" />} chevron={false} onClick={() => openExternal(legal.providerAgreementUrl!)} />
          )}
          <ListRow icon={<ShieldCheck size={19} />} title="Privacy Policy" subtitle="Opens getaidapp.com"
            trailing={<ExternalLink size={16} aria-hidden="true" />} chevron={false} onClick={() => openExternal(legal.privacyUrl)} />
        </List>

        <form className="auth__form legal-gate__form" onSubmit={(event) => { event.preventDefault(); void submit() }}>
          <LegalConsentCheckbox checked={agreed} onChange={setAgreed} providerAgreementUrl={legal.providerAgreementUrl} />
          {error && <p className="ui-alert ui-alert--danger auth__message" role="alert"><AlertCircle size={16} aria-hidden="true" /> <span>{error}</span></p>}
          <Button type="submit" block size="lg" disabled={!agreed} loading={saving} loadingLabel="Saving…">Agree and continue</Button>
        </form>

        <footer className="auth__footer">
          <button type="button" className="auth__switch" onClick={() => void signOut('user')}>Not now — sign out</button>
        </footer>
      </section>
    </main>
  )
}
