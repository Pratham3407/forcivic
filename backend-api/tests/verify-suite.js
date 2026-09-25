// ForLok backend integration verification suite (run against a LIVE server).
//   node tests/verify-suite.js [--phase 2]
// Phase 1: full auth/OTP lifecycle/isolation/ownership tests + issue creation;
//          persists state to os.tmpdir()/forlok-verify-state.json.
// Phase 2: after a backend restart — persistence checks (issue + profile still
//          present), no-seed check, replay/used-code check on the SAME number.
// Requires: BASE_URL (default http://localhost:5000/api/v1).

const fs = require('fs');
const os = require('os');
const path = require('path');

const BASE_URL = process.env.BASE_URL || 'http://localhost:5000/api/v1';
const STATE_FILE = path.join(os.tmpdir(), 'forlok-verify-state.json');

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, detail) {
  if (cond) {
    passed += 1;
    console.log(`  ok  ${name}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`FAIL  ${name} ${detail ? ':: ' + detail : ''}`);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function http(method, urlPath, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {}
  return { status: res.status, json };
}

async function requestOtp(contact, mode = 'signup') {
  return http('POST', '/auth/request-otp', { body: { contact, mode } });
}

async function verifyOtp(contact, otp, extra = {}) {
  return http('POST', '/auth/verify-otp', { body: { contact, otp, ...extra } });
}

const freshPhone = () => '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
const PHONE_A = freshPhone(); // registration + ownership + persistence
const PHONE_B = freshPhone(); // second user (isolation)
const PHONE_C = freshPhone(); // rate-limit / cooldown flow
const PHONE_D = freshPhone(); // attempt cap
// Location-validation phones: one request + one verify each (per-contact
// cooldown makes repeated OTPs on one number too slow for the suite).
const PHONE_L1 = freshPhone(); // unknown pincode
const PHONE_L2 = freshPhone(); // pincode/state mismatch
const PHONE_L3 = freshPhone(); // latitude without longitude
const PHONE_L4 = freshPhone(); // happy-path canonical location + lat/lng

async function phase1() {
  console.log('--- Phase 1: auth, OTP lifecycle, isolation, ownership ---');

  // ---- PHONE_A: happy path (single OTP request; wrong-verify does not reset cooldown)
  let r = await requestOtp(PHONE_A);
  check('request-otp A -> 200 with isNewUser flag', r.status === 200 && typeof r.json.isNewUser === 'boolean', JSON.stringify(r.json));
  const codeA = r.json.otpDemo;
  check('demo mode exposes otpDemo (no real provider configured)', /^\d{6}$/.test(codeA || ''), codeA);

  r = await verifyOtp(PHONE_A, '000000', { name: 'User A', pincode: '834001' });
  check('wrong OTP -> 401 INVALID_OTP', r.status === 401 && r.json.error.code === 'INVALID_OTP', JSON.stringify(r.json));

  r = await verifyOtp(PHONE_A, codeA, { name: 'User A', pincode: '834001' });
  check('correct OTP -> 200 { token, user } (registration)', r.status === 200 && !!r.json.token && !!r.json.user, JSON.stringify(r.json));
  if (r.status !== 200) throw new Error('registration failed, cannot continue: ' + JSON.stringify(r.json));
  const tokenA = r.json.token;
  const userA = r.json.user;
  check('A user.id present', !!userA.id);

  r = await verifyOtp(PHONE_A, codeA);
  check('replay used code -> OTP_USED (single-use)', r.status === 401 && r.json.error.code === 'OTP_USED', JSON.stringify(r.json));

  r = await http('GET', '/users/me', { token: tokenA });
  check('GET /users/me returns the SAME user verify-otp returned', r.status === 200 && r.json.id === userA.id && r.json.name === userA.name && r.json.contact === userA.contact, JSON.stringify(r.json));

  r = await http('PATCH', '/users/me', { token: tokenA, body: { name: 'User A Updated', pincode: '826001' } });
  check('PATCH profile -> 200 updated', r.status === 200 && r.json.name === 'User A Updated' && r.json.pincode === '826001', JSON.stringify(r.json));
  check('pincode change does NOT auto-derive district (user chooses it)', r.json.district === 'Ranchi', r.json.district);
  r = await http('GET', '/users/me', { token: tokenA });
  check('profile persisted after re-GET', r.json.name === 'User A Updated' && r.json.pincode === '826001');

  r = await http('PATCH', '/users/me', { token: tokenA, body: { points: 99999, contact: PHONE_B } });
  check('PATCH protected fields -> 403 FORBIDDEN_FIELD', r.status === 403 && r.json.error.code === 'FORBIDDEN_FIELD', JSON.stringify(r.json));

  // ---- PHONE_B: second user, full isolation
  r = await requestOtp(PHONE_B);
  const codeB = r.json.otpDemo;
  r = await verifyOtp(PHONE_B, codeB, { name: 'User B', pincode: '831001' });
  check('B registers', r.status === 200 && !!r.json.token);
  const tokenB = r.json.token;
  const userB = r.json.user;
  check('A and B have distinct ids', userA.id !== userB.id);

  // ---- Account gates on request-otp (mode is honored server-side).
  // A blocked attempt must NOT mint an OTP — so it must NOT consume the
  // per-contact cooldown/budget either: the immediate signup on the same
  // number succeeds, and a blocked repeat is 404, never 429.
  const PHONE_GATE = freshPhone(); // never registered
  r = await requestOtp(PHONE_GATE, 'login');
  check('login on unknown number -> 404 ACCOUNT_NOT_FOUND', r.status === 404 && r.json.error.code === 'ACCOUNT_NOT_FOUND', JSON.stringify(r.json));
  check('blocked login carries a plain-language message', typeof r.json.error.message === 'string' && r.json.error.message.length > 10, JSON.stringify(r.json));
  check('blocked login returns NO otpDemo (no OTP minted/delivered)', r.json.otpDemo === undefined, JSON.stringify(r.json));
  r = await requestOtp(PHONE_GATE, 'login');
  check('repeat blocked login -> still 404 (not 429: per-contact budget untouched)', r.status === 404 && r.json.error.code === 'ACCOUNT_NOT_FOUND', JSON.stringify(r.json));
  r = await requestOtp(PHONE_GATE, 'signup');
  check('signup on same number after blocked logins -> 200 immediately (no cooldown burned)', r.status === 200 && r.json.isNewUser === true && /^\d{6}$/.test(r.json.otpDemo || ''), JSON.stringify(r.json));
  r = await requestOtp(freshPhone());
  check('legacy no-mode unknown number -> 200 (backward compatible)', r.status === 200 && r.json.isNewUser === true, JSON.stringify(r.json));
  r = await requestOtp(PHONE_A, 'signup');
  check('signup on REGISTERED number -> 404 ACCOUNT_EXISTS', r.status === 404 && r.json.error.code === 'ACCOUNT_EXISTS', JSON.stringify(r.json));

  // ---- Bug-fix regression: district/state are user-chosen, never derived.
  r = await http('PATCH', '/users/me', { token: tokenB, body: { district: 'Dhanbad', state: 'Jharkhand' } });
  check('PATCH district/state -> 200 persisted', r.status === 200 && r.json.district === 'Dhanbad' && r.json.state === 'Jharkhand', JSON.stringify(r.json));
  r = await http('PATCH', '/users/me', { token: tokenB, body: { district: 'Madeupville' } });
  check('PATCH unknown district -> 422 rejected', r.status === 422, JSON.stringify(r.json));
  r = await http('PATCH', '/users/me', { token: tokenB, body: { pincode: '834001' } });
  check('PATCH pincode alone does NOT re-derive district (no assumptions)', r.status === 200 && r.json.district === 'Dhanbad', JSON.stringify(r.json));
  check('B state stays Jharkhand', r.json.state === 'Jharkhand');

  // ---- Location validation: the backend is the final authority.
  // India Post pincode lookup endpoint.
  r = await http('GET', '/location/pincode/380061');
  check('GET /location/pincode/380061 -> 200 canonical Gujarat/Ahmedabad', r.status === 200 && r.json.state === 'Gujarat' && r.json.city === 'Ahmedabad' && r.json.district === 'Ahmedabad', JSON.stringify(r.json));
  r = await http('GET', '/location/pincode/999999');
  check('GET /location/pincode/999999 -> 404 PINCODE_NOT_FOUND', r.status === 404 && r.json.error.code === 'PINCODE_NOT_FOUND', JSON.stringify(r.json));
  r = await http('GET', '/location/pincode/12345');
  check('GET /location/pincode/12345 -> 400 INVALID_PINCODE', r.status === 400 && r.json.error.code === 'INVALID_PINCODE', JSON.stringify(r.json));

  // Signup with an unknown pincode is rejected outright.
  r = await requestOtp(PHONE_L1);
  r = await verifyOtp(PHONE_L1, r.json.otpDemo, { name: 'Loc User 1', pincode: '999999' });
  check('signup with unknown pincode -> 422 PINCODE_NOT_FOUND', r.status === 422 && r.json.error.code === 'PINCODE_NOT_FOUND', JSON.stringify(r.json));

  // A pincode may not be paired with a different state.
  r = await requestOtp(PHONE_L2);
  r = await verifyOtp(PHONE_L2, r.json.otpDemo, { name: 'Loc User 2', pincode: '834001', state: 'Maharashtra' });
  check('signup pincode/state mismatch -> 422 LOCATION_MISMATCH', r.status === 422 && r.json.error.code === 'LOCATION_MISMATCH', JSON.stringify(r.json));

  // GPS coordinates are registered together or not at all.
  r = await requestOtp(PHONE_L3);
  r = await verifyOtp(PHONE_L3, r.json.otpDemo, { name: 'Loc User 3', pincode: '834001', latitude: 23.37 });
  check('signup latitude without longitude -> 422', r.status === 422, JSON.stringify(r.json));

  // Happy path: GPS-detected location is stored canonically and immutably.
  r = await requestOtp(PHONE_L4);
  r = await verifyOtp(PHONE_L4, r.json.otpDemo, {
    name: 'Loc User 4',
    pincode: '380061',
    state: 'Gujarat',
    latitude: 23.0225,
    longitude: 72.5714,
  });
  check('signup stores canonical state/city/district from pincode', r.status === 200 && r.json.user.state === 'Gujarat' && r.json.user.city === 'Ahmedabad' && r.json.user.district === 'Ahmedabad', JSON.stringify(r.json));
  check('signup persists registered GPS latitude/longitude', r.status === 200 && r.json.user.latitude === 23.0225 && r.json.user.longitude === 72.5714, JSON.stringify(r.json));
  if (r.status !== 200) throw new Error('location happy-path registration failed: ' + JSON.stringify(r.json));
  const tokenL4 = r.json.token;
  r = await http('GET', '/users/me', { token: tokenL4 });
  check('GET /users/me returns registered latitude/longitude', r.status === 200 && r.json.latitude === 23.0225 && r.json.longitude === 72.5714, JSON.stringify(r.json));
  r = await http('PATCH', '/users/me', { token: tokenL4, body: { latitude: 0, longitude: 0 } });
  check('PATCH latitude/longitude -> 403 (registered location is immutable)', r.status === 403 && r.json.error.code === 'FORBIDDEN_FIELD', JSON.stringify(r.json));

  // ---- Bug-fix regression: leaderboard rows carry id -> client can dedup.
  r = await http('GET', '/users/leaderboard?district=Dhanbad');
  const dhanbadBoard = Array.isArray(r.json) ? r.json.filter((e) => e.id === userB.id) : [];
  check('leaderboard entries include id', Array.isArray(r.json) && r.json.every((e) => !!e.id), JSON.stringify(r.json));
  check('leaderboard lists B exactly once (no duplicate rows)', dhanbadBoard.length === 1, JSON.stringify(r.json));

  // ---- Ownership: A creates an issue; server derives reportedBy.userId from JWT
  r = await http('POST', '/issues', {
    token: tokenA,
    body: {
      title: 'Verify-suite pothole A',
      description: 'Integration test issue created by the verification suite.',
      categoryId: 'roads_infra',
      category: 'Roads & Infrastructure',
      department: 'PWD / Roads',
      pincode: '826001',
      latitude: 23.7956,
      longitude: 86.4304,
      locationName: 'Dhanbad test location',
    },
  });
  check('A creates issue -> 201', r.status === 201 && !!r.json._id, JSON.stringify(r.json));
  const issueA = r.json;
  check('issue.reportedBy.userId === A._id (server-derived, never client-supplied)', issueA.reportedBy && String(issueA.reportedBy.userId) === userA.id, JSON.stringify(issueA.reportedBy));

  r = await http('PATCH', `/issues/${issueA.ticketId}/status`, { token: tokenB, body: { status: 'Verified/Closed', note: 'sneaky' } });
  check('B cannot verify A\'s issue -> 403', r.status === 403, JSON.stringify(r.json));

  // ---- Bug-fix regression: creator's own upvote is recorded on create.
  r = await http('GET', `/issues/${issueA.ticketId}`, { token: tokenA });
  check('creator sees hasUpvoted=true on own issue immediately', r.status === 200 && r.json.hasUpvoted === true, JSON.stringify(r.json));
  check('creator issue starts at upvotes=1', r.status === 200 && r.json.upvotes === 1, JSON.stringify(r.json));
  r = await http('POST', `/issues/${issueA.ticketId}/upvote`, { token: tokenA, body: {} });
  check('creator tapping upvote TOGGLES OFF (0, not 2)', r.status === 200 && r.json.issue.upvotes === 0 && r.json.hasUpvoted === false, JSON.stringify(r.json));
  r = await http('GET', `/issues/${issueA.ticketId}`, { token: tokenB });
  check('B\'s view of same issue: hasUpvoted false', r.status === 200 && r.json.hasUpvoted === false, JSON.stringify(r.json));

  // ---- Flag -> moderation: the issue status flips to 'Flagged' + flagCount++
  r = await http('POST', `/issues/${issueA.ticketId}/flag`, { token: tokenB, body: { reason: 'spam_duplicate', note: 'Duplicate of another report' } });
  check('B flags A\'s issue -> 201', r.status === 201, JSON.stringify(r.json));
  check('flag response echoes issue status=Flagged', r.json.issue && r.json.issue.status === 'Flagged', JSON.stringify(r.json));
  check('flag response echoes flagCount=1', r.json.issue && r.json.issue.flagCount === 1, JSON.stringify(r.json));

  r = await http('GET', `/issues/${issueA.ticketId}`);
  check('GET issue after flag -> status "Flagged", flagCount 1', r.status === 200 && r.json.status === 'Flagged' && r.json.flagCount === 1, JSON.stringify(r.json));

  r = await http('POST', `/issues/${issueA.ticketId}/flag`, { token: tokenB, body: { reason: 'other' } });
  check('duplicate flag -> 409 DUPLICATE_FLAG', r.status === 409 && r.json.error.code === 'DUPLICATE_FLAG', JSON.stringify(r.json));

  r = await http('POST', `/issues/${issueA.ticketId}/flag`, { token: tokenB, body: { reason: 'not_a_reason' } });
  check('invalid flag reason -> 400 INVALID_REASON', r.status === 400 && r.json.error.code === 'INVALID_REASON', JSON.stringify(r.json));

  r = await http('POST', `/issues/${issueA.ticketId}/flag`, { body: { reason: 'other' } });
  check('unauthenticated flag -> 401 NO_TOKEN', r.status === 401 && r.json.error.code === 'NO_TOKEN', JSON.stringify(r.json));

  r = await http('POST', '/issues', {
    token: tokenB,
    body: {
      title: 'Verify-suite pothole B',
      description: 'Integration test issue B.',
      categoryId: 'sanitation_waste',
      category: 'Sanitation & Waste',
      department: 'Sanitation',
      pincode: '831001',
      latitude: 22.8046,
      longitude: 86.2029,
      locationName: 'Sakchi test location',
    },
  });
  check('B creates issue -> 201', r.status === 201);
  const issueB = r.json;

  r = await http('GET', '/notifications', { token: tokenA });
  check('A notifications contain A\'s issue ticket', Array.isArray(r.json) && r.json.some((n) => n.issueTicketId === issueA.ticketId), JSON.stringify(r.json));
  check('A notifications do NOT contain B\'s ticket (isolation)', Array.isArray(r.json) && !r.json.some((n) => n.issueTicketId === issueB.ticketId));

  r = await http('GET', '/notifications', { token: tokenB });
  check('B notifications contain B\'s ticket', Array.isArray(r.json) && r.json.some((n) => n.issueTicketId === issueB.ticketId));
  check('B notifications do NOT contain A\'s ticket (isolation)', Array.isArray(r.json) && !r.json.some((n) => n.issueTicketId === issueA.ticketId));

  r = await http('GET', '/issues?pincode=826001');
  check('pincode-filtered list contains A\'s issue', r.status === 200 && r.json.some((i) => i.ticketId === issueA.ticketId));

  // ---- PHONE_C: resend cooldown -> 429 RATE_LIMITED -> wait -> success
  r = await requestOtp(PHONE_C);
  check('C request-otp #1 -> 200', r.status === 200);
  r = await requestOtp(PHONE_C);
  check('C immediate resend -> 429 RATE_LIMITED', r.status === 429 && r.json.error.code === 'RATE_LIMITED', JSON.stringify(r.json));
  check('RATE_LIMITED carries retryAfter > 0', Number(r.json.error.retryAfter) > 0, String(r.json.error.retryAfter));
  const retryAfter = Number(r.json.error.retryAfter) || 30;
  console.log(`  waiting ${retryAfter + 1}s for cooldown to expire...`);
  await sleep((retryAfter + 1) * 1000);
  r = await requestOtp(PHONE_C);
  check('C resend after cooldown -> 200 with new code', r.status === 200 && /^\d{6}$/.test(r.json.otpDemo || ''), JSON.stringify(r.json));
  r = await verifyOtp(PHONE_C, r.json.otpDemo, { name: 'User C', pincode: '834001' });
  check('C verifies with fresh code -> logged in', r.status === 200 && !!r.json.token);

  // ---- PHONE_D: attempt cap (cap check precedes increment -> 4th submission blocked)
  r = await requestOtp(PHONE_D);
  const codeD = r.json.otpDemo;
  for (let i = 1; i <= 3; i += 1) {
    r = await verifyOtp(PHONE_D, '999999');
    check(`D wrong attempt #${i} -> INVALID_OTP`, r.status === 401 && r.json.error.code === 'INVALID_OTP');
  }
  r = await verifyOtp(PHONE_D, '999999');
  check('D 4th submission blocked -> ATTEMPTS_EXCEEDED', r.status === 401 && r.json.error.code === 'ATTEMPTS_EXCEEDED', JSON.stringify(r.json));

  // Save state for phase 2
  fs.writeFileSync(STATE_FILE, JSON.stringify({
    userA: { id: userA.id, phone: PHONE_A, name: 'User A Updated', pincode: '826001' },
    issueA: { ticketId: issueA.ticketId, _id: issueA._id },
    issueB: { ticketId: issueB.ticketId },
  }));
  console.log(`  state saved -> ${STATE_FILE}`);
}

async function phase2() {
  console.log('--- Phase 2: persistence after backend restart + no-seed ---');
  const state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));

  let r = await requestOtp(state.userA.phone, 'login');
  const codeA = r.json.otpDemo;
  r = await verifyOtp(state.userA.phone, codeA);
  check('A re-logs in after restart (existing user, login path)', r.status === 200 && !!r.json.token, JSON.stringify(r.json));
  const tokenA = r.json.token;

  r = await http('GET', '/users/me', { token: tokenA });
  check('A profile persists across restart (name+pincode)', r.json.name === state.userA.name && r.json.pincode === state.userA.pincode, JSON.stringify(r.json));

  r = await http('GET', `/issues/${state.issueA.ticketId}`);
  check('A\'s issue persists across restart', r.status === 200 && r.json._id === state.issueA._id, JSON.stringify(r.json));
  check('persisted issue still carries reportedBy.userId = A', r.json.reportedBy && String(r.json.reportedBy.userId) === state.userA.id);

  r = await http('GET', '/issues');
  check('issue list still a plain array', Array.isArray(r.json));
  console.log(`  total issues in DB: ${r.json.length}`);
}

(async () => {
  const idx = process.argv.indexOf('--phase');
  const phase = idx > -1 ? Number(process.argv[idx + 1]) : 1;
  try {
    if (phase === 1) await phase1();
    else await phase2();
  } catch (err) {
    failed += 1;
    failures.push(`suite crashed: ${err.message}`);
    console.error(err);
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failures.length) {
    console.log('FAILURES:', failures.join(' | '));
    process.exit(1);
  }
})();