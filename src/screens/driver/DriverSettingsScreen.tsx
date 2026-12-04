/**
 * Driver settings: who is signed in, documents and vehicle, help & safety, log out. Real data only.
 */

import { useState } from 'react'
import { AlertCircle, Banknote, Phone as PhoneIcon, ChevronLeft, ExternalLink, FileCheck2, FileSignature, FileText, LifeBuoy, LogOut, ShieldCheck, Trash2, Truck } from 'lucide-react'
import { openExternal, PRIVACY_URL, PROVIDER_AGREEMENT_URL, TERMS_URL } from '../../lib/legal'
import { apiService } from '../../services/api'
import { signOut } from '../../auth/signOut'
import { formatPrice } from '../../lib/money'
import { formatUsPhone } from '../../lib/phone'
import PhoneNumberSheet from '../../components/profile/PhoneNumberSheet'
import BottomSheet from '../../components/ui/BottomSheet'
import Button from '../../components/ui/Button'
import { useAuthStore } from '../../store/useAuthStore'
import { driverVehicleSummary } from '../../lib/driverVehicle'
import type { Driver } from '../../types'
import { SafetyMenuItem } from '../../components/safety/Safety'
import { List, ListRow } from '../../components/ui/ListRow'
import PersonAvatar from '../../components/ui/PersonAvatar'
import SectionHeader from '../../components/ui/SectionHeader'

export default function DriverSettingsScreen({ onBack, onOpenDocuments, onOpenVehicle, onOpenHelp, onOpenEarnings, onLogout }: {
  onBack: () => void
  onOpenEarnings?: () => void
  onOpenDocuments: () => void
  onOpenVehicle: () => void
  onOpenHelp: () => void
  onLogout: () => void
}) {
  const user = useAuthStore((state) => state.user) as Driver | null
  const name = user ? [user.firstName, user.lastName].filter(Boolean).join(' ') : ''
  // App Store 5.1.1(v): every account can be deleted in the app — drivers too.
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [unsent, setUnsent] = useState(0)
  const [showPhone, setShowPhone] = useState(false)

  const openDelete = () => {
    setDeleteError(null)
    setConfirmDelete(true)
    // Provider Agreement §21: earnings not yet sent to Stripe — say so before they delete.
    void apiService.getDriverEarnings().then((result) => setUnsent(result.success && result.data ? result.data.pending : 0)).catch(() => setUnsent(0))
  }

  const deleteAccount = async () => {
    setDeleting(true)
    setDeleteError(null)
    const result = await apiService.deleteAccount()
    setDeleting(false)
    if (!result.success) {
      setDeleteError(result.error || 'Unable to delete your account. Please try again.')
      return
    }
    setConfirmDelete(false)
    void signOut('deleted')
  }

  return (
    <>
      <button type="button" className="ui-back" onClick={onBack}>
        <ChevronLeft size={22} aria-hidden="true" /> Back
      </button>
      <header className="ui-screen-title"><h1>Settings</h1></header>

      {user && (
        <section className="account-identity" aria-label="Signed in as">
          <div>
            <strong>{name || 'AID driver'}</strong>
            {user.email && <small>{user.email}</small>}
          </div>
          <PersonAvatar name={name} size="lg" />
        </section>
      )}

      <section className="ui-section" aria-labelledby="driver-settings-work">
        <SectionHeader id="driver-settings-work" title="Your work" />
        <List>
          {onOpenEarnings && <ListRow icon={<Banknote size={19} />} title="Earnings & payouts" subtitle="What you've made and where it goes" onClick={onOpenEarnings} />}
          <ListRow icon={<FileCheck2 size={19} />} title="Documents" subtitle="Verification and renewals" onClick={onOpenDocuments} />
          <ListRow icon={<PhoneIcon size={19} />} title="Phone number" subtitle={user?.phone ? formatUsPhone(user.phone) : 'Add a number customers can call'} hasPopup onClick={() => setShowPhone(true)} />
          <ListRow icon={<Truck size={19} />} title="Vehicle & equipment"
            subtitle={driverVehicleSummary(user?.vehicle) || 'Add the vehicle customers look for'} onClick={onOpenVehicle} />
        </List>
      </section>

      <section className="ui-section" aria-labelledby="driver-settings-help">
        <SectionHeader id="driver-settings-help" title="Help & safety" />
        <List>
          <ListRow icon={<LifeBuoy size={19} />} title="Help & Support" subtitle="Report a problem, get answers" onClick={onOpenHelp} />
          <SafetyMenuItem audience="driver" />
        </List>
      </section>

      <section className="ui-section" aria-labelledby="driver-settings-legal">
        <SectionHeader id="driver-settings-legal" title="Legal" />
        <List>
          <ListRow icon={<FileText size={19} />} title="Terms and Conditions" trailing={<ExternalLink size={16} aria-hidden="true" />} chevron={false} onClick={() => openExternal(TERMS_URL)} />
          <ListRow icon={<FileSignature size={19} />} title="Provider Agreement" trailing={<ExternalLink size={16} aria-hidden="true" />} chevron={false} onClick={() => openExternal(PROVIDER_AGREEMENT_URL)} />
          <ListRow icon={<ShieldCheck size={19} />} title="Privacy Policy" trailing={<ExternalLink size={16} aria-hidden="true" />} chevron={false} onClick={() => openExternal(PRIVACY_URL)} />
        </List>
      </section>

      <section className="ui-section" aria-label="Sign out">
        <List>
          <ListRow icon={<LogOut size={19} />} title="Log out" chevron={false} onClick={onLogout} />
          <ListRow icon={<Trash2 size={19} />} title="Delete account" tone="danger" chevron={false} hasPopup onClick={openDelete} />
        </List>
      </section>

      {showPhone && <PhoneNumberSheet onClose={() => setShowPhone(false)} />}
      {confirmDelete && (
        <BottomSheet title="Permanently delete account?" titleId="driver-delete-title" describedBy="driver-delete-text" role="alertdialog" showClose={false}
          dismissible={!deleting} onClose={() => setConfirmDelete(false)}
          footer={(
            <>
              {deleteError && <p role="alert" className="ui-alert ui-alert--danger"><AlertCircle size={16} aria-hidden="true" /> {deleteError}</p>}
              <Button variant="destructive" block size="lg" loading={deleting} loadingLabel="Deleting account…" onClick={() => void deleteAccount()}>Delete my account permanently</Button>
              <Button variant="secondary" block disabled={deleting} onClick={() => setConfirmDelete(false)}>Keep my account</Button>
            </>
          )}>
          <p id="driver-delete-text" className="sheet-text">This removes your driver account, documents, vehicle details and job history. Earnings already sent to your Stripe account stay there. This cannot be undone.</p>
          {unsent > 0 && (
            <p className="ui-alert ui-alert--warning" role="note">
              <AlertCircle size={16} aria-hidden="true" /> You have {formatPrice(unsent)} in earnings that haven't been sent yet. Finish payout setup in Earnings &amp; payouts, or contact support before deleting, so you don't lose them.
            </p>
          )}
        </BottomSheet>
      )}
    </>
  )
}
