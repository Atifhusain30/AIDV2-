/**
 * A8: where AID takes requests. Launch area (owner decision 2026-12-04): Dallas–Fort Worth,
 * within 40 miles of downtown Dallas, 24/7.
 *
 * The pickup point must be inside the area; a tow drop-off may be outside it (tows are capped
 * by pricing.js instead). The public GET /api/service-area lets the app warn the customer before
 * they fill in a request, but this server check is the one that counts.
 *
 * Configure with SERVICE_AREA_NAME, SERVICE_AREA_CENTER_LAT, SERVICE_AREA_CENTER_LNG and
 * SERVICE_AREA_RADIUS_MILES. A value that is set but invalid stops the server at startup rather
 * than silently opening (or closing) the whole country.
 */
const EARTH_RADIUS_MILES = 3958.8;
const OUTSIDE_SERVICE_AREA_CODE = 'outside_service_area';

const DEFAULT_SERVICE_AREA = Object.freeze({
  name: 'Dallas–Fort Worth',
  center: Object.freeze({ lat: 32.7767, lng: -96.797 }), // downtown Dallas
  radiusMiles: 40,
});

const toRadians = (degrees) => (degrees * Math.PI) / 180;

function milesBetween(from, to) {
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(a));
}

function createServiceArea({ name, center, radiusMiles } = DEFAULT_SERVICE_AREA) {
  if (typeof name !== 'string' || !name.trim()) throw new Error('Service area needs a name');
  if (!center || !Number.isFinite(center.lat) || Math.abs(center.lat) > 90 || !Number.isFinite(center.lng) || Math.abs(center.lng) > 180) {
    throw new Error('Service area center must be a valid latitude/longitude');
  }
  if (!Number.isFinite(radiusMiles) || radiusMiles <= 0 || radiusMiles > 500) throw new Error('Service area radius must be between 0 and 500 miles');
  const area = Object.freeze({ name: name.trim(), center: Object.freeze({ lat: center.lat, lng: center.lng }), radiusMiles });
  const message = `AID isn't available here yet. We currently serve the ${area.name} area.`;
  return Object.freeze({
    ...area,
    contains: (point) => Boolean(point) && Number.isFinite(point.lat) && Number.isFinite(point.lng) && milesBetween(area.center, point) <= area.radiusMiles,
    outsideMessage: message,
    toJSON: () => ({ name: area.name, center: area.center, radiusMiles: area.radiusMiles, hours: '24/7' }),
  });
}

function serviceAreaFromEnv(env = process.env) {
  const number = (key, fallback) => {
    const raw = env[key];
    if (raw === undefined || raw === '') return fallback;
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new Error(`${key} must be a number`);
    return value;
  };
  return createServiceArea({
    name: env.SERVICE_AREA_NAME || DEFAULT_SERVICE_AREA.name,
    center: { lat: number('SERVICE_AREA_CENTER_LAT', DEFAULT_SERVICE_AREA.center.lat), lng: number('SERVICE_AREA_CENTER_LNG', DEFAULT_SERVICE_AREA.center.lng) },
    radiusMiles: number('SERVICE_AREA_RADIUS_MILES', DEFAULT_SERVICE_AREA.radiusMiles),
  });
}

module.exports = { createServiceArea, serviceAreaFromEnv, milesBetween, DEFAULT_SERVICE_AREA, OUTSIDE_SERVICE_AREA_CODE };
