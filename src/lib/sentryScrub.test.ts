import { describe, expect, it } from 'vitest'
import { scrubBreadcrumb, scrubEvent, scrubString } from './sentryScrub'

describe('Sentry privacy filter (app + admin)', () => {
  it('removes contact details, tokens, keys and exact positions from text', () => {
    const text = scrubString('casey@example.com (214) 555-0100 Bearer abc.def eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig pk_test_123abc 32.77612, -96.79693')
    for (const leak of ['casey@example.com', '555-0100', 'abc.def', 'eyJhbGci', 'pk_test_123abc', '32.77612']) expect(text).not.toContain(leak)
  })

  it('events keep only the account id, no request body/headers/query, no local variables', () => {
    const event = scrubEvent({
      message: 'saving 1500 Marilla for casey@example.com',
      exception: { values: [{ value: 'phone +12145550100 invalid', stacktrace: { frames: [{ function: 'save', vars: { password: 'hunter2' } }] } }] },
      request: { method: 'GET', url: 'https://getaidapp.com/reset?token=abc#access_token=xyz', headers: { Authorization: 'Bearer x' }, data: { phone: '1' }, cookies: 'c' },
      user: { id: 'u-9', email: 'casey@example.com', username: 'Casey', ip_address: '1.2.3.4' },
      extra: { address: '1500 Marilla St', lat: 32.7, count: 2 },
      breadcrumbs: [{ category: 'fetch', data: { url: 'https://api.maptiler.com/geocoding/1500%20Marilla.json?key=k', method: 'GET' } }],
    })
    const text = JSON.stringify(event)
    for (const leak of ['casey@example.com', '12145550100', 'hunter2', 'token=abc', 'access_token', 'Bearer', 'Casey', '1.2.3.4', '1500 Marilla St', 'key=k']) expect(text).not.toContain(leak)
    expect(event.user).toEqual({ id: 'u-9' })
    expect(event.request).toEqual({ method: 'GET', url: 'https://getaidapp.com/reset' })
    expect(event.extra).toEqual({ address: '[REDACTED]', lat: '[REDACTED]', count: 2 })
  })

  it('console breadcrumbs are reduced to a marker (the app may print anything)', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'user casey@example.com', data: { arguments: ['x'] } })).toEqual({ category: 'console', message: '[console]', data: undefined })
  })
})
