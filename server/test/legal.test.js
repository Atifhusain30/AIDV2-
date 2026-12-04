const test = require('node:test');
const assert = require('node:assert/strict');
const { LEGAL_VERSION, legalStatus, checkAcceptance } = require('../legal');

test('a new version asks everyone again; the accepted version does not', () => {
  const customer = { role: 'customer', legalAcceptedVersion: '2026-12-04', legalAcceptedAt: '2026-12-04T06:00:00Z' };
  assert.equal(legalStatus(customer, '2026-12-04').needsAcceptance, false);
  assert.equal(legalStatus(customer, '2027-03-01').needsAcceptance, true, 'material change → ask again');
  assert.equal(legalStatus({ role: 'driver' }).needsAcceptance, true);
  assert.equal(legalStatus({ role: 'admin' }).needsAcceptance, false);
  assert.equal(legalStatus(null).needsAcceptance, false);
});

test('acceptance needs ageConfirmed === true and the current version', () => {
  assert.equal(checkAcceptance({ version: LEGAL_VERSION, ageConfirmed: true }), null);
  assert.equal(checkAcceptance({ version: LEGAL_VERSION }).status, 400);
  assert.equal(checkAcceptance({ version: LEGAL_VERSION, ageConfirmed: 1 }).status, 400);
  assert.equal(checkAcceptance(null).status, 400);
  assert.equal(checkAcceptance({ version: 'old', ageConfirmed: true }).status, 409);
});

test('the version is a date-like id and the documents are the published pages', () => {
  assert.match(LEGAL_VERSION, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(legalStatus({ role: 'customer' }).termsUrl, 'https://getaidapp.com/terms');
  assert.equal(legalStatus({ role: 'customer' }).privacyUrl, 'https://getaidapp.com/privacy');
});
