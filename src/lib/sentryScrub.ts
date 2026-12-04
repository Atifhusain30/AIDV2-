/**
 * Privacy filter for everything the app or admin site sends to Sentry (mirrors server/redact.js).
 * Removes emails, phone numbers, tokens/keys, exact coordinates, query strings and request bodies;
 * keeps only the account id as the "user".
 */

type Dict = Record<string, unknown>

const PATTERNS: [RegExp, string][] = [
  [/Bearer\s+[^\s,;"']+/gi, 'Bearer [REDACTED]'],
  [/\beyJ[\w-]{5,}\.[\w-]{5,}\.[\w-]+/g, '[REDACTED_JWT]'],
  [/\b(?:sk|rk|pk)_(?:live|test)_\w+/g, '[REDACTED_KEY]'],
  [/\b(pi|seti)_\w+_secret_\w+/g, '[REDACTED_KEY]'],
  [/\bsb_(?:secret|publishable)_[\w-]+/g, '[REDACTED_KEY]'],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[REDACTED_EMAIL]'],
  [/-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/g, '[REDACTED_COORDS]'],
  [/(?<![\w-])\+?\d(?:[\s().-]*\d){9,14}(?![\w-])/g, '[REDACTED_PHONE]'],
]
const SENSITIVE_KEY = /authorization|cookie|passw|secret|token|signature|api[-_]?key|session|^(email|phone|address|street|plate|first_?name|last_?name|full_?name|name|lat|lng|lon|latitude|longitude|body|message|note|notes|text|description)$/i

export function scrubString(value: string): string {
  let text = value
  for (const [pattern, replacement] of PATTERNS) text = text.replace(pattern, replacement)
  return text
}

const stripQuery = (url: string) => scrubString(url.split('?')[0].split('#')[0])

export function scrubData(value: unknown, key = '', depth = 0): unknown {
  if (key && SENSITIVE_KEY.test(key)) return value == null ? value : '[REDACTED]'
  if (typeof value === 'string') return key === 'url' || key === 'from' || key === 'to' ? stripQuery(value) : scrubString(value)
  if (value === null || typeof value !== 'object') return value
  if (depth > 5) return '[Truncated]'
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => scrubData(item, '', depth + 1))
  const out: Dict = {}
  for (const [childKey, child] of Object.entries(value as Dict)) out[childKey] = scrubData(child, childKey, depth + 1)
  return out
}

interface ScrubbableEvent {
  message?: string
  exception?: { values?: { value?: string; stacktrace?: { frames?: Dict[] } }[] }
  request?: { url?: string; method?: string; headers?: Dict; data?: unknown; cookies?: unknown; query_string?: unknown }
  user?: { id?: string | number } & Dict
  extra?: Dict
  breadcrumbs?: ({ message?: string; data?: Dict } & Dict)[]
  transaction?: string
  spans?: { description?: string; data?: Dict }[]
}

export function scrubEvent<T>(input: T): T {
  const event = input as unknown as ScrubbableEvent
  if (!event || typeof event !== 'object') return input
  if (event.message) event.message = scrubString(event.message)
  for (const exception of event.exception?.values || []) {
    if (exception.value) exception.value = scrubString(exception.value)
    for (const frame of exception.stacktrace?.frames || []) delete frame.vars
  }
  if (event.request) event.request = { method: event.request.method, url: event.request.url ? stripQuery(event.request.url) : undefined }
  if (event.user) event.user = event.user.id != null ? { id: String(event.user.id) } : undefined
  if (event.extra) event.extra = scrubData(event.extra) as Dict
  if (event.breadcrumbs) event.breadcrumbs = event.breadcrumbs.map((crumb) => scrubBreadcrumb(crumb))
  if (event.transaction) event.transaction = stripQuery(event.transaction)
  for (const span of event.spans || []) {
    if (span.description) span.description = stripQuery(span.description)
    if (span.data) span.data = scrubData(span.data) as Dict
  }
  return input
}

export function scrubBreadcrumb<T>(input: T): T {
  const crumb = input as unknown as { message?: string; data?: Dict; category?: string }
  if (!crumb || typeof crumb !== 'object') return input
  // Console breadcrumbs can carry anything the app printed; keep only the level/category.
  if (crumb.category === 'console') return { ...crumb, message: '[console]', data: undefined } as T
  if (crumb.message) crumb.message = scrubString(crumb.message)
  if (crumb.data) crumb.data = scrubData(crumb.data) as Dict
  return input
}
