// Pluggable SMS gateway for OTP delivery. The provider is selected by the
// SMS_PROVIDER env var; every provider implements the same sendOtp interface so
// new gateways are drop-in modules. Provider credentials live ONLY in backend
// environment variables — never in source code or the mobile app.
//
//   SMS_PROVIDER=none      (default) demo mode: log the code to the console and
//                          (with SMS_DEMO_MODE=1) expose it as otpDemo in the
//                          request-otp response for local Expo testing.
//   SMS_PROVIDER=fast2sms  real delivery via Fast2SMS bulkV2 OTP route.
//                          Requires FAST2SMS_API_KEY; optional FAST2SMS_SENDER_ID.

const SMS_PROVIDER = process.env.SMS_PROVIDER || 'none';
const SMS_DEMO_MODE = process.env.SMS_DEMO_MODE !== '0';

// Injectable for tests: a mock gateway server can override the target URL.
const FAST2SMS_URL = process.env.FAST2SMS_URL || 'https://www.fast2sms.com/dev/bulkV2';
const SMS_REQUEST_TIMEOUT_MS = parseInt(process.env.SMS_REQUEST_TIMEOUT_MS || '6000', 10);

function isRealProvider() {
  return SMS_PROVIDER !== 'none' && SMS_PROVIDER !== 'console';
}

// Send a 6-digit OTP to an Indian mobile number via Fast2SMS bulkV2 (route: otp).
// Fast2SMS accepts a bare 10-digit number; the API key authenticates the sender.
async function sendViaFast2Sms(contact, code) {
  const apiKey = process.env.FAST2SMS_API_KEY;
  if (!apiKey) {
    throw new Error('FAST2SMS_API_KEY is not set (SMS_PROVIDER=fast2sms requires it)');
  }

  const body = { route: 'otp', variables_values: String(code), numbers: String(contact) };
  const senderId = process.env.FAST2SMS_SENDER_ID;
  if (senderId) body.sender_id = senderId;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SMS_REQUEST_TIMEOUT_MS);
  let response;
  try {
    response = await fetch(FAST2SMS_URL, {
      method: 'POST',
      headers: {
        authorization: String(apiKey).trim(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('SMS gateway timed out — try again in a moment');
    }
    throw new Error(`SMS gateway unreachable: ${err.message}`);
  } finally {
    clearTimeout(timer);
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok || (data && data.return === false)) {
    const reason = data && data.message ? ` (${data.message})` : '';
    throw new Error(`SMS gateway rejected the request${reason}`);
  }

  return { ok: true, provider: 'fast2sms', message: data && data.message ? data.message : 'sent' };
}

// Public interface used by the auth controller. Returns { ok:true, provider }
// when a real gateway sent the message, or { ok:true, demo:true, code } in
// demo mode so the controller can surface the code for local testing.
async function sendOtp(contact, code) {
  if (!isRealProvider()) {
    return { ok: true, demo: true, code: String(code) };
  }
  if (SMS_PROVIDER === 'fast2sms') {
    return sendViaFast2Sms(contact, code);
  }
  throw new Error(`Unsupported SMS_PROVIDER: ${SMS_PROVIDER}`);
}

module.exports = { sendOtp, isRealProvider, SMS_PROVIDER, SMS_DEMO_MODE, FAST2SMS_URL, SMS_REQUEST_TIMEOUT_MS };
