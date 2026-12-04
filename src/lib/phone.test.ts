import { describe, expect, it } from 'vitest'
// @ts-ignore -- Node built-in, only in tests
import { createRequire } from 'node:module'
import { formatUsPhone, normalizeUsPhone, telHref } from './phone'

declare const process: { cwd(): string }
const server = createRequire(import.meta.url)(`${process.cwd()}/server/phone.js`) as { normalizeUsPhone: (v: unknown) => string | null }

const CASES: [string, string | null][] = [
  ['(214) 555-0100', '+12145550100'],
  ['214.555.0100', '+12145550100'],
  ['+1 214 555 0100', '+12145550100'],
  ['12145550100', '+12145550100'],
  ['2145550100', '+12145550100'],
  ['555-0100', null],           // too short
  ['(114) 555-0100', null],     // area code can't start with 1
  ['(214) 155-0100', null],     // exchange can't start with 1
  ['+44 20 7946 0958', null],   // not US
  ['', null],
  ['call me', null],
]

describe('US phone numbers', () => {
  it('normalizes to E.164 and rejects what cannot be dialed — same answer on app and server', () => {
    for (const [input, expected] of CASES) {
      expect(normalizeUsPhone(input), input).toBe(expected)
      expect(server.normalizeUsPhone(input), `server ${input}`).toBe(expected)
    }
    expect(server.normalizeUsPhone(undefined)).toBeNull()
  })

  it('shows numbers the familiar way and dials them reliably', () => {
    expect(formatUsPhone('+12145550100')).toBe('(214) 555-0100')
    expect(formatUsPhone('oops')).toBe('oops')
    expect(telHref('(214) 555-0100')).toBe('tel:+12145550100')
    expect(telHref('555')).toBeNull()
    expect(telHref(undefined)).toBeNull()
  })
})
