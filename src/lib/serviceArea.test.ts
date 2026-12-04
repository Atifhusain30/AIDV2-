import { describe, expect, it } from 'vitest'
import { isInsideServiceArea, isServiceArea, milesBetween, outsideAreaMessage, OUTSIDE_SERVICE_AREA_CODE } from './serviceArea'

// Mirrors server/serviceArea.js defaults and server/test/serviceArea.test.js places, so both sides agree.
const DFW = { name: 'Dallas–Fort Worth', center: { lat: 32.7767, lng: -96.797 }, radiusMiles: 40, hours: '24/7' }

describe('A8 service area (client mirror of the server rule)', () => {
  it('matches the server: DFW suburbs inside, other Texas cities outside', () => {
    for (const point of [{ lat: 32.7555, lng: -97.3308 }, { lat: 33.0198, lng: -96.6989 }, { lat: 33.1507, lng: -96.8236 }, { lat: 32.7357, lng: -97.1081 }, { lat: 33.2148, lng: -97.1331 }]) {
      expect(isInsideServiceArea(DFW, point)).toBe(true)
    }
    for (const point of [{ lat: 31.5493, lng: -97.1467 }, { lat: 30.2672, lng: -97.7431 }, { lat: 29.7604, lng: -95.3698 }]) {
      expect(isInsideServiceArea(DFW, point)).toBe(false)
    }
    expect(isInsideServiceArea(DFW, { lat: Number.NaN, lng: -96.8 })).toBe(false)
  })

  it('uses the same distance as the server (Dallas → Fort Worth ≈ 31 mi)', () => {
    const miles = milesBetween(DFW.center, { lat: 32.7555, lng: -97.3308 })
    expect(miles).toBeGreaterThan(30)
    expect(miles).toBeLessThan(32)
  })

  it('message and error code match the server', () => {
    expect(outsideAreaMessage(DFW)).toBe("AID isn't available here yet. We currently serve the Dallas–Fort Worth area.")
    expect(OUTSIDE_SERVICE_AREA_CODE).toBe('outside_service_area')
  })

  it('rejects malformed area responses', () => {
    expect(isServiceArea(DFW)).toBe(true)
    for (const bad of [null, {}, { name: 'x', radiusMiles: 'far', center: { lat: 1, lng: 1 } }, { name: 'x', radiusMiles: 5 }]) expect(isServiceArea(bad)).toBe(false)
  })
})
