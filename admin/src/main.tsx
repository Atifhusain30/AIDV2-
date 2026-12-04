import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import AdminApp from './AdminApp'
import './admin.css'
import { initAdminMonitoring, Sentry } from './monitoring'

// Error reporting first, so a crash while starting up is captured (off without a DSN).
initAdminMonitoring(import.meta.env.VITE_API_URL || 'http://127.0.0.1:3001')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Sentry.ErrorBoundary fallback={<p role="alert" style={{ padding: 24 }}>Something went wrong. Reload the page to continue.</p>}>
      <AdminApp />
    </Sentry.ErrorBoundary>
  </StrictMode>,
)
