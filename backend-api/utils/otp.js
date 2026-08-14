const crypto = require('crypto');

// In-memory, single-process OTP store (demo-grade). Swap for Redis if the API
// ever scales past one process — the interface (requestOtp/verifyOtp) stays.
// NOTE: in-memory means codes die on process restart; requestOtp will simply
// mint a fresh code, so a restart followed by a resend is always safe.
// TTL, attempt caps, resend cooldown and request caps come from env so they are
// tunable without code changes.

const OTP_TTL_MS = parseInt(process.env.OTP_TTL_MINUTES || '5', 10) * 60 * 1000;
const OTP_MAX_ATTEMPTS = parseInt(process.env.OTP_MAX_ATTEMPTS || '3', 10);
const OTP_RESEND_COOLDOWN_MS = parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS || '30', 10) * 1000;
const OTP_MAX_REQUESTS_PER_WINDOW = parseInt(process.env.OTP_MAX_REQUESTS_PER_WINDOW || '5', 10);
const OTP_REQUEST_WINDOW_MS = parseInt(process.env.OTP_REQUEST_WINDOW_MINUTES || '10', 10) * 60 * 1000;

const store = new Map(); // contact -> { codeHash, salt, expiresAt, attempts, lastSentAt }
const requestLog = new Map(); // contact -> number[] of request timestamps

function generateOtp() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

function hashOtp(code, salt) {
  return crypto.createHash('sha256').update(`${salt}:${code}`).digest('hex');
}

// Per-contact request rate limiting: at most OTP_MAX_REQUESTS_PER_WINDOW OTP
// requests per sliding OTP_REQUEST_WINDOW_MS, and at most one OTP per
// OTP_RESEND_COOLDOWN_MS (resend spam protection). Returns seconds to wait.
function requestAllowed(contact) {
  const now = Date.now();

  const windowStart = now - OTP_REQUEST_WINDOW_MS;
  const recent = (requestLog.get(contact) || []).filter((t) => t > windowStart);
  if (recent.length >= OTP_MAX_REQUESTS_PER_WINDOW) {
    const oldestInWindow = Math.min(...recent);
    return { ok: false, code: 'TOO_MANY_REQUESTS', retryAfter: Math.ceil((oldestInWindow + OTP_REQUEST_WINDOW_MS - now) / 1000) };
  }

  const record = store.get(contact);
  if (record && record.lastSentAt && now - record.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
    const retryAfter = Math.ceil((record.lastSentAt + OTP_RESEND_COOLDOWN_MS - now) / 1000);
    return { ok: false, code: 'RATE_LIMITED', retryAfter };
  }

  return { ok: true };
}

// Store a fresh OTP for the contact (invalidating any previous code). Returns
// { ok:false } with a retryAfter when a cooldown/cap is active, otherwise the
// minted code so the caller can hand it to the SMS gateway.
function requestOtp(contact) {
  const allowed = requestAllowed(contact);
  if (!allowed.ok) {
    return { ok: false, code: allowed.code, retryAfter: allowed.retryAfter };
  }

  const code = generateOtp();
  const salt = crypto.randomBytes(16).toString('hex');
  const now = Date.now();
  store.set(contact, {
    codeHash: hashOtp(code, salt),
    salt,
    expiresAt: now + OTP_TTL_MS,
    attempts: 0,
    lastSentAt: now,
  });

  const recent = (requestLog.get(contact) || []).filter((t) => t > now - OTP_REQUEST_WINDOW_MS);
  recent.push(now);
  requestLog.set(contact, recent);

  return { ok: true, code };
}

// Verify a submitted code. Single-use: any successful verification (or an
// expired entry) removes the record so the same code cannot be replayed.
function verifyOtp(contact, submittedCode) {
  const record = store.get(contact);
  if (!record) return { ok: false, code: 'OTP_USED', message: 'OTP is invalid, already used, or was never requested for this number' };
  if (Date.now() > record.expiresAt) {
    store.delete(contact);
    return { ok: false, code: 'OTP_EXPIRED', message: 'The OTP has expired. Request a new one.' };
  }
  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    store.delete(contact);
    return { ok: false, code: 'ATTEMPTS_EXCEEDED', message: 'Too many incorrect attempts. Request a new OTP.' };
  }
  if (hashOtp(String(submittedCode), record.salt) !== record.codeHash) {
    record.attempts += 1;
    const attemptsLeft = OTP_MAX_ATTEMPTS - record.attempts;
    return { ok: false, code: 'INVALID_OTP', message: 'Incorrect OTP.', attemptsLeft };
  }
  store.delete(contact);
  return { ok: true };
}

module.exports = {
  generateOtp,
  hashOtp,
  requestOtp,
  verifyOtp,
  requestAllowed,
  OTP_TTL_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_MAX_REQUESTS_PER_WINDOW,
};