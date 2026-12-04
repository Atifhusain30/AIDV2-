const test = require('node:test');
const assert = require('node:assert/strict');
const { createServiceArea, serviceAreaFromEnv, milesBetween, DEFAULT_SERVICE_AREA } = require('../serviceArea');

const PLACES = {
  fortWorth: { lat: 32.7555, lng: -97.3308 },
  plano: { lat: 33.0198, lng: -96.6989 },
  frisco: { lat: 33.1507, lng: -96.8236 },
  arlington: { lat: 32.7357, lng: -97.1081 },
  denton: { lat: 33.2148, lng: -97.1331 },
  mckinney: { lat: 33.1972, lng: -96.6397 },
  waco: { lat: 31.5493, lng: -97.1467 },
  austin: { lat: 30.2672, lng: -97.7431 },
  houston: { lat: 29.7604, lng: -95.3698 },
};

test('default area is Dallas–Fort Worth, 40 miles around downtown Dallas', () => {
  const area = serviceAreaFromEnv({});
  assert.equal(area.name, 'Dallas–Fort Worth');
  assert.equal(area.radiusMiles, 40);
  assert.deepEqual(area.center, DEFAULT_SERVICE_AREA.center);
  for (const name of ['fortWorth', 'plano', 'frisco', 'arlington', 'denton', 'mckinney']) assert.equal(area.contains(PLACES[name]), true, name);
  for (const name of ['waco', 'austin', 'houston']) assert.equal(area.contains(PLACES[name]), false, name);
  assert.equal(area.contains(area.center), true);
});

test('distance is great-circle miles (Dallas → Fort Worth ≈ 31 mi)', () => {
  const miles = milesBetween(DEFAULT_SERVICE_AREA.center, PLACES.fortWorth);
  assert.ok(miles > 30 && miles < 32, `got ${miles}`);
});

test('missing or broken coordinates are never inside', () => {
  const area = createServiceArea();
  for (const point of [null, undefined, {}, { lat: NaN, lng: -96.8 }, { lat: '32.7', lng: '-96.8' }]) assert.equal(area.contains(point), false);
});

test('env overrides work and an invalid value stops startup instead of opening the country', () => {
  const austin = serviceAreaFromEnv({ SERVICE_AREA_NAME: 'Austin', SERVICE_AREA_CENTER_LAT: '30.2672', SERVICE_AREA_CENTER_LNG: '-97.7431', SERVICE_AREA_RADIUS_MILES: '25' });
  assert.equal(austin.contains(PLACES.austin), true);
  assert.equal(austin.contains(PLACES.fortWorth), false);
  assert.match(austin.outsideMessage, /Austin area/);
  assert.throws(() => serviceAreaFromEnv({ SERVICE_AREA_RADIUS_MILES: 'lots' }), /must be a number/);
  assert.throws(() => serviceAreaFromEnv({ SERVICE_AREA_RADIUS_MILES: '0' }), /radius/);
  assert.throws(() => serviceAreaFromEnv({ SERVICE_AREA_RADIUS_MILES: '5000' }), /radius/);
  assert.throws(() => serviceAreaFromEnv({ SERVICE_AREA_CENTER_LAT: '95' }), /center/);
});

test('public JSON has only the shape the app needs', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(createServiceArea())), {
    name: 'Dallas–Fort Worth', center: { lat: 32.7767, lng: -96.797 }, radiusMiles: 40, hours: '24/7',
  });
});
