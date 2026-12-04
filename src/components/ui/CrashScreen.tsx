/**
 * Shown if the app itself crashes while drawing a screen (the error is reported to Sentry).
 * Plain, self-contained styles so it still renders when the rest of the UI can't.
 */
export default function CrashScreen() {
  return (
    <main role="alert" style={{ minHeight: '100dvh', display: 'grid', placeContent: 'center', gap: 16, padding: 32, background: '#000', color: '#f5f3ee', textAlign: 'center', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <h1 style={{ margin: 0, fontSize: 22 }}>Something went wrong</h1>
      <p style={{ margin: 0, color: '#b9b6ae', lineHeight: 1.5 }}>AID hit a problem and needs to restart. If you need roadside help right now and this keeps happening, call 911 in an emergency.</p>
      <button type="button" onClick={() => window.location.reload()} style={{ justifySelf: 'center', minHeight: 48, padding: '0 28px', border: 0, borderRadius: 12, background: '#6d28d9', color: '#fff', fontSize: 16, fontWeight: 600 }}>Restart AID</button>
    </main>
  )
}
