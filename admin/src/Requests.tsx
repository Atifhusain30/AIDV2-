/**
 * Waiting requests: customers waiting for a driver right now (oldest first) and requests that went
 * unserved in the last 7 days. A request still unaccepted after `alertAfterMinutes` is highlighted so
 * the owner can call a driver before it closes at `expiryMinutes`. Refreshes every 30 seconds.
 */

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Clock3, RefreshCw, Users } from 'lucide-react'
import { adminApi } from './api'
import { EmptyState, LoadError, SkeletonTable } from './ui'
import type { AdminRequests } from './types'

const REFRESH_MS = 30_000

export const minutesSince = (iso: string, now = Date.now()) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000))

function when(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function Phone({ phone }: { phone: string }) {
  if (!phone) return <span className="muted">No phone</span>
  return <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a>
}

export default function Requests({ onCount }: { onCount?: (waiting: number) => void }) {
  const [data, setData] = useState<AdminRequests | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [, setTick] = useState(0)

  const refresh = useCallback(async () => {
    setRefreshing(true)
    try {
      const result = await adminApi.listRequests()
      setData(result)
      setError(null)
      onCount?.(result.waiting.length)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load requests.')
    } finally {
      setRefreshing(false)
    }
  }, [onCount])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, REFRESH_MS)
    // Keeps the "waiting" minutes current between refreshes.
    const clock = window.setInterval(() => setTick((value) => value + 1), 15_000)
    return () => { window.clearInterval(timer); window.clearInterval(clock) }
  }, [refresh])

  const late = data ? data.waiting.filter((item) => minutesSince(item.createdAt) >= data.alertAfterMinutes) : []

  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1>Waiting requests</h1>
          <p className="muted">Customers waiting for a driver right now. Requests close automatically after {data?.expiryMinutes ?? 15} minutes with no driver, and the customer's card hold is released.</p>
        </div>
        <button type="button" className="btn btn--ghost" onClick={() => void refresh()} disabled={refreshing}><RefreshCw size={16} className={refreshing ? 'spin' : undefined} aria-hidden="true" />Refresh</button>
      </header>

      {data && (
        <p className="requests-summary" role="status">
          <Users size={15} aria-hidden="true" /> {data.driversOnline} verified driver{data.driversOnline === 1 ? '' : 's'} online now
        </p>
      )}
      {late.length > 0 && data && (
        <p className="alert alert--safety" role="alert">
          <AlertTriangle size={15} aria-hidden="true" /> {late.length} customer{late.length === 1 ? ' has' : 's have'} waited {data.alertAfterMinutes}+ minutes with no driver. Call a driver or the customer.
        </p>
      )}

      <section className="card card--flush" aria-labelledby="waiting-now">
        <h2 id="waiting-now" className="card__heading">Waiting now</h2>
        {error && data === null && <LoadError title="Couldn't load requests" message={error} onRetry={() => void refresh()} retrying={refreshing} />}
        {error && data !== null && <p role="alert" className="alert alert--inset">Couldn't refresh: {error}</p>}
        {data === null && !error && <SkeletonTable rows={3} cols={5} label="Loading waiting requests" />}
        {data?.waiting.length === 0 && <EmptyState icon={<Clock3 size={22} />} title="No one is waiting" body="New requests appear here until a driver accepts them." />}
        {data && data.waiting.length > 0 && (
          <table className="table">
            <caption className="sr-only">Requests waiting for a driver</caption>
            <thead><tr><th scope="col">Service</th><th scope="col">Customer</th><th scope="col">Phone</th><th scope="col">Pickup</th><th scope="col">Waiting</th><th scope="col">Closes in</th></tr></thead>
            <tbody>
              {data.waiting.map((item) => {
                const waited = minutesSince(item.createdAt)
                const isLate = waited >= data.alertAfterMinutes
                return (
                  <tr key={item.id} className={isLate ? 'row--safety' : undefined}>
                    <td><strong>{item.serviceName}</strong></td>
                    <td>{item.customer.name}</td>
                    <td><Phone phone={item.customer.phone} /></td>
                    <td className="report-preview">{item.address}</td>
                    <td>{isLate ? <span className="badge badge--rejected">{waited} min</span> : `${waited} min`}</td>
                    <td>{Math.max(0, data.expiryMinutes - waited)} min</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="card card--flush requests-unserved" aria-labelledby="unserved">
        <h2 id="unserved" className="card__heading">Went unserved · last 7 days</h2>
        {data?.unserved.length === 0 && <EmptyState icon={<Clock3 size={22} />} title="Every request found a driver" body="Requests that close with no driver, or whose driver stops responding, are listed here." />}
        {data && data.unserved.length > 0 && (
          <table className="table">
            <caption className="sr-only">Requests that went unserved in the last 7 days</caption>
            <thead><tr><th scope="col">When</th><th scope="col">Service</th><th scope="col">Customer</th><th scope="col">Phone</th><th scope="col">Pickup</th><th scope="col">What happened</th></tr></thead>
            <tbody>
              {data.unserved.map((item) => (
                <tr key={item.id}>
                  <td>{when(item.endedAt)}</td>
                  <td><strong>{item.serviceName}</strong></td>
                  <td>{item.customer.name}</td>
                  <td><Phone phone={item.customer.phone} /></td>
                  <td className="report-preview">{item.address}</td>
                  <td>{item.reason === 'driver_unresponsive' ? 'Driver stopped responding' : 'No driver accepted in time'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
