/**
 * US phone numbers (mirrors server/phone.js). Stored and dialed as E.164 ("+12145550100"),
 * shown as "(214) 555-0100".
 */

export const PHONE_ERROR = 'Enter a 10-digit US mobile number, like (214) 555-0100.'

/** "+1XXXXXXXXXX" for a valid US number, otherwise null. */
export function normalizeUsPhone(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  let digits = value.replace(/\D/g, '')
  if (digits.length === 11 && digits[0] === '1') digits = digits.slice(1)
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(digits)) return null
  return `+1${digits}`
}

/** "(214) 555-0100" for a valid number; anything else is returned as typed. */
export function formatUsPhone(value: string | null | undefined): string {
  const e164 = normalizeUsPhone(value)
  if (!e164) return value || ''
  const d = e164.slice(2)
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
}

/** tel: link that always dials, or null when the number isn't usable. */
export function telHref(value: string | null | undefined): string | null {
  const e164 = normalizeUsPhone(value)
  return e164 ? `tel:${e164}` : null
}
