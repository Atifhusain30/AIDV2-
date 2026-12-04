/**
 * Terms + Privacy Policy acceptance (Terms opening paragraph “by clicking I AGREE”, §4 age 18+,
 * §40 material changes). The app shows these documents at sign-up and asks again whenever
 * LEGAL_VERSION changes; the server records which version each account accepted and when.
 *
 * LEGAL_VERSION identifies the current document set. Bump it ONLY for a material change to the
 * Terms or the Privacy Policy: every customer and driver is then asked to accept again before
 * using the app. (Typo fixes on the website don't need a bump.) The app mirrors this value in
 * src/lib/legal.ts (a test keeps them equal).
 */
const LEGAL_VERSION = '2026-12-04'; // Terms effective 2026-10-12 + Privacy Policy effective 2026-12-04
const LEGAL_DOCUMENTS = Object.freeze({
  termsUrl: 'https://getaidapp.com/terms',
  privacyUrl: 'https://getaidapp.com/privacy',
});
const LEGAL_ACCEPTANCE_REQUIRED_CODE = 'legal_acceptance_required';
const LEGAL_VERSION_OUTDATED_CODE = 'legal_version_outdated';

/** What GET /api/me reports. Admins (staff, web only) are not asked. */
function legalStatus(profile, currentVersion = LEGAL_VERSION) {
  const acceptedVersion = (profile && profile.legalAcceptedVersion) || null;
  const appUser = Boolean(profile) && (profile.role === 'customer' || profile.role === 'driver');
  return {
    currentVersion,
    acceptedVersion,
    acceptedAt: (profile && profile.legalAcceptedAt) || null,
    needsAcceptance: appUser && acceptedVersion !== currentVersion,
    ...LEGAL_DOCUMENTS,
  };
}

/** Validates POST /api/me/legal-acceptance: explicit 18+ confirmation and the current version. */
function checkAcceptance(body, currentVersion = LEGAL_VERSION) {
  if (!body || body.ageConfirmed !== true) {
    return { status: 400, error: 'Confirm that you are 18 or older to use AID.' };
  }
  if (body.version !== currentVersion) {
    return { status: 409, error: 'The Terms or Privacy Policy were just updated. Please review the latest version.', code: LEGAL_VERSION_OUTDATED_CODE };
  }
  return null;
}

module.exports = { LEGAL_VERSION, LEGAL_DOCUMENTS, LEGAL_ACCEPTANCE_REQUIRED_CODE, LEGAL_VERSION_OUTDATED_CODE, legalStatus, checkAcceptance };
