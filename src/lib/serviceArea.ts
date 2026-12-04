/**
 * A8: the launch service area (Dallas–Fort Worth, 40 miles around downtown Dallas, 24/7).
 * The server (server/serviceArea.js) owns the area and refuses pickups outside it; the app reads
 * GET /api/service-area so the customer learns on the location step, before filling in a request.
 * If the area can't be loaded the app doesn't guess: the server's answer is shown on submit.
 */
export interface ServiceArea {
  name: string
  center: { lat: number; lng: number }
  radiusMiles: number
  hours: string
}

export const OUTSIDE_SERVICE_AREA_CODE = 'outside_service_area'

const EARTH_RADIUS_MILES = 3958.8
const toRadians = (degrees: number) => (degrees * Math.PI) / 180

/** Great-circle miles — the same formula the server uses, so both sides agree at the edge. */
export function milesBetween(from: { lat: number; lng: number }, to: { lat: number; lng: number }): number {
  const dLat = toRadians(to.lat - from.lat)
  const dLng = toRadians(to.lng - from.lng)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(a))
}

export function isInsideServiceArea(area: ServiceArea, point: { lat: number; lng: number }): boolean {
  return Number.isFinite(point.lat) && Number.isFinite(point.lng) && milesBetween(area.center, point) <= area.radiusMiles
}

export function outsideAreaMessage(area: ServiceArea): string {
  return `AID isn't available here yet. We currently serve the ${area.name} area.`
}

export function isServiceArea(value: unknown): value is ServiceArea {
  const area = value as ServiceArea | null
  return Boolean(area) && typeof area!.name === 'string' && Number.isFinite(area!.radiusMiles) &&
    Number.isFinite(area!.center?.lat) && Number.isFinite(area!.center?.lng)
}
