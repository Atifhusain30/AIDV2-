import { describe, expect, it } from 'vitest'
// @ts-ignore -- Node built-in, only in tests
import { readFileSync } from 'node:fs'
import { LEGAL_VERSION, PRIVACY_URL, TERMS_URL, isLegalStatus, signupConsented } from './legal'
import { profileToUser } from '../auth/serverProfile'

declare const process: { cwd(): string }

describe('Terms + Privacy (client mirror of server/legal.js)', () => {
  it('the version and document links match the server', () => {
    const server = readFileSync(`${process.cwd()}/server/legal.js`, 'utf8')
    expect(server).toContain(`const LEGAL_VERSION = '${LEGAL_VERSION}'`)
    expect(server).toContain(`termsUrl: '${TERMS_URL}'`)
    expect(server).toContain(`privacyUrl: '${PRIVACY_URL}'`)
  })

  it('a sign-up tick only counts for the exact version with the 18+ confirmation', () => {
    expect(signupConsented({ legal_version: LEGAL_VERSION, age_confirmed: true }, LEGAL_VERSION)).toBe(true)
    expect(signupConsented({ legal_version: LEGAL_VERSION, age_confirmed: 'true' }, LEGAL_VERSION)).toBe(false)
    expect(signupConsented({ legal_version: '2020-01-01', age_confirmed: true }, LEGAL_VERSION)).toBe(false)
    expect(signupConsented(null, LEGAL_VERSION)).toBe(false)
  })

  it('the server status reaches the app user; a malformed one is dropped (never assumed accepted)', () => {
    const legal = { currentVersion: LEGAL_VERSION, acceptedVersion: null, acceptedAt: null, needsAcceptance: true, termsUrl: TERMS_URL, privacyUrl: PRIVACY_URL }
    const base = { id: 'u', email: 'a@b.c', role: 'customer' as const, status: 'active', firstName: 'A', lastName: 'B', phone: '', createdAt: '2026-12-04' }
    expect(profileToUser({ ...base, legal }).legal).toEqual(legal)
    expect('legal' in profileToUser({ ...base, legal: { nope: true } as never })).toBe(false)
    expect(isLegalStatus(legal)).toBe(true)
  })
})
