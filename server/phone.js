/**
 * US phone numbers (AID is US-only, Terms §1). Stored as E.164 ("+12145550100") so the apps' Call
 * buttons always dial; shown to people as "(214) 555-0100". Mirrored in src/lib/phone.ts.
 */

/** "+1XXXXXXXXXX" for a valid US/NANP number, otherwise null. Accepts any punctuation and an optional leading 1. */
function normalizeUsPhone(value) {
  if (typeof value !== 'string') return null;
  let digits = value.replace(/\D/g, '');
  if (digits.length === 11 && digits[0] === '1') digits = digits.slice(1);
  // NANP: area code and exchange can't start with 0 or 1.
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(digits)) return null;
  return `+1${digits}`;
}

const PHONE_ERROR = 'Enter a 10-digit US mobile number, like (214) 555-0100.';

module.exports = { normalizeUsPhone, PHONE_ERROR };
