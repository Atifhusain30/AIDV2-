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

test('drivers also accept the Provider Agreement; customers are not asked for it', () => {
  const { currentVersionFor, PROVIDER_AGREEMENT_VERSION } = require('../legal');
  assert.equal(currentVersionFor('customer'), LEGAL_VERSION);
  assert.equal(currentVersionFor('driver'), `${LEGAL_VERSION}+provider-${PROVIDER_AGREEMENT_VERSION}`);
  assert.ok(currentVersionFor('driver').length <= 40, 'fits the database column check');
  const driverStatus = legalStatus({ role: 'driver' });
  assert.equal(driverStatus.currentVersion, currentVersionFor('driver'));
  assert.equal(driverStatus.providerAgreementUrl, 'https://getaidapp.com/provider-agreement');
  assert.equal('providerAgreementUrl' in legalStatus({ role: 'customer' }), false);
  // A driver who accepted only Terms + Privacy is asked again (for the Provider Agreement).
  assert.equal(legalStatus({ role: 'driver', legalAcceptedVersion: LEGAL_VERSION }).needsAcceptance, true);
  assert.equal(legalStatus({ role: 'driver', legalAcceptedVersion: currentVersionFor('driver') }).needsAcceptance, false);
});

test('the version is a date-like id and the documents are the published pages', () => {
  assert.match(LEGAL_VERSION, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(legalStatus({ role: 'customer' }).termsUrl, 'https://getaidapp.com/terms');
  assert.equal(legalStatus({ role: 'customer' }).privacyUrl, 'https://getaidapp.com/privacy');
});
