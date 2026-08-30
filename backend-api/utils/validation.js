// Shared validation helpers for the auth/profile flows. Keep this file free of
// model imports so it stays testable in isolation (Node assertion suites).

// '9835190214' | '+91 98351 90214' | '09123456789' -> '9835190214'
function normalizeContact(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

const isValidMobile = (contact) => /^[6-9][0-9]{9}$/.test(normalizeContact(contact));

const isValidPincode = (pincode) => /^[1-9][0-9]{5}$/.test(String(pincode || ''));

// Standard error helper: sets the response status + a machine-readable code,
// then throws so the repo's error middleware emits { error: { code, message } }.
// Optional `extras` (e.g. { attemptsLeft }) are carried on the error and
// forwarded by the error middleware as additive fields on the payload.
function fail(res, status, code, message, extras) {
  res.status(status);
  const err = new Error(message);
  err.code = code;
  if (extras) Object.assign(err, extras);
  throw err;
}

module.exports = { normalizeContact, isValidMobile, isValidPincode, fail };
