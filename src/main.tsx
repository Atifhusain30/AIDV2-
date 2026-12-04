import React from 'react'
import ReactDOM from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import App from './App'
import './index.css'
import 'leaflet/dist/leaflet.css'
import './rebrand.css'
import { initializeCapacitor } from './capacitor'
import { initMonitoring, setMonitoringUser } from './lib/monitoring'
import { useAuthStore } from './store/useAuthStore'
import * as SentryReact from '@sentry/react'
import CrashScreen from './components/ui/CrashScreen'

// Error reporting starts first so a crash during startup is captured too (off without a DSN).
initMonitoring()
const userKey = (user: { id: string; role?: string } | null) => (user ? `${user.id}:${user.role}` : '')
let lastUser = ''
useAuthStore.subscribe((state) => {
  const user = state.isAuthenticated && state.user ? { id: state.user.id, role: state.user.role } : null
  if (userKey(user) === lastUser) return
  lastUser = userKey(user)
  setMonitoringUser(user)
})

// Initialize Capacitor for native platforms
initializeCapacitor()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {/* F4: framer-motion follows the phone's Reduce Motion setting (slides/scales become fades or nothing). */}
    <MotionConfig reducedMotion="user">
      <SentryReact.ErrorBoundary fallback={<CrashScreen />}>
        <App />
      </SentryReact.ErrorBoundary>
    </MotionConfig>
  </React.StrictMode>,
)



