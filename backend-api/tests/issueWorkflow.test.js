// Issue workflow integrity tests: status-transition legality, assignment
// prerequisites, role authority, and zone scope on the two administrative
// mutation endpoints — PATCH /issues/:id/status and PATCH /issues/:id/assign.
//
//   node tests/issueWorkflow.test.js
//
// These are the regression checks for the workflow-integrity rules: an issue can
// never reach Assigned / In Progress / Resolved / Verified-Closed without its
// prerequisites, invalid jumps and out-of-scope calls are rejected, and a
// rejected call leaves no incorrect state and no false history behind.
//
// Each admin-tier actor is exercised through the controller the route wires up,
// with req.user carrying the same scope claims the JWT middleware attaches.
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { updateIssueStatus, assignContractor } = require('../controllers/issueController');
const Issue = require('../models/Issue');
const Admin = require('../models/Admin');
const { STATUS_TRANSITIONS } = require('../../shared/constants');

let mongoServer;
let passed = 0;
let failed = 0;

function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`  ok    ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function mockRes() {
  const res = {};
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data) => {
    res.data = data;
    return res;
  };
  return res;
}

function request(user, id, body) {
  return { user, params: { id: String(id) }, body, app: { get: () => null } };
}

const ZONE_A = new mongoose.Types.ObjectId();
const ZONE_B = new mongoose.Types.ObjectId();
const WARD_A = new mongoose.Types.ObjectId();
const CITY = new mongoose.Types.ObjectId();

// Authenticated identities. Scope fields mirror middleware/authMiddleware.js,
// which reads them from the live account (never from stale token claims).
const actors = {};
let contractorA;
let contractorB;
let inactiveContractor;
let zoneAdminAId;

let ticketSeq = 0;

async function makeAdmin(role, extra = {}) {
  return Admin.create({
    adminId: `ADM-${++ticketSeq}`,
    name: `${role} ${ticketSeq}`,
    email: `acct${ticketSeq}@forlok.test`,
    password: 'secret123',
    role,
    ...extra,
  });
}

async function makeIssue({ status = 'Reported', assignedWorker, reportedBy, zoneId = ZONE_A, wardId }) {
  return Issue.create({
    ticketId: `TKT-WF-${++ticketSeq}`,
    category: 'Roads & Infrastructure',
    categoryId: 'roads_infra',
    title: 'Pothole on Main Road',
    description: 'Deep pothole near the school gate',
    locationName: 'Ward 5, Main Road',
    pincode: '390001',
    department: 'PWD / Roads',
    status,
    location: { type: 'Point', coordinates: [73.18, 22.31] },
    zoneId,
    cityId: CITY,
    ...(wardId ? { wardId } : {}),
    ...(assignedWorker ? { assignedWorker } : {}),
    ...(reportedBy ? { reportedBy } : {}),
  });
}

async function seed() {
  const zoneAdminA = await makeAdmin('district_admin', { zoneId: ZONE_A });
  zoneAdminAId = zoneAdminA._id;
  const zoneAdminB = await makeAdmin('district_admin', { zoneId: ZONE_B });
  const cityAdmin = await makeAdmin('city_admin', { cityId: CITY });
  const wardAdmin = await makeAdmin('ward_admin', { wardId: WARD_A, zoneId: ZONE_A, department: 'PWD / Roads' });
  // Contractors carry their coverage: zoneIds (multi-zone) or a legacy zoneId.
  contractorA = await makeAdmin('contractor', { zoneIds: [ZONE_A], cityId: CITY, phone: '9000000001' });
  contractorB = await makeAdmin('contractor', { zoneIds: [ZONE_B], cityId: CITY, phone: '9000000002' });
  inactiveContractor = await makeAdmin('contractor', { zoneIds: [ZONE_A], cityId: CITY, isActive: false });

  actors.zoneAdminA = { id: zoneAdminA._id, role: 'district_admin', zoneId: ZONE_A };
  actors.zoneAdminB = { id: zoneAdminB._id, role: 'district_admin', zoneId: ZONE_B };
  actors.cityAdmin = { id: cityAdmin._id, role: 'city_admin', cityId: CITY };
  actors.wardAdmin = { id: wardAdmin._id, role: 'ward_admin', wardId: WARD_A, department: 'PWD / Roads' };
  actors.contractorA = { id: contractorA._id, role: 'contractor' };
  actors.citizen = { id: new mongoose.Types.ObjectId(), role: 'civilian' };
}

// `fail()` sets res.status() then throws; the handler's own catch hands it to
// next() (the third Express argument), exactly as Express does, and
// errorMiddleware turns it into the {error:{code,message}} body — so a rejection
// is observed here as an error carrying the same machine code the client gets.
async function statusChange(user, issue, status, extra = {}) {
  const res = mockRes();
  const onError = (err) => { res.error = err; };
  try {
    await updateIssueStatus(request(user, issue._id, { status, ...extra }), res, onError);
  } catch (err) {
    res.error = res.error || err;
  }
  return res;
}

async function assign(user, issue, body) {
  const res = mockRes();
  const onError = (err) => { res.error = err; };
  try {
    await assignContractor(request(user, issue._id, body), res, onError);
  } catch (err) {
    res.error = res.error || err;
  }
  return res;
}

// The machine code a real client would receive (see middleware/errorMiddleware.js).
function codeOf(res) {
  return res.error ? res.error.code : undefined;
}

async function run() {
  const admin = actors.zoneAdminA;

  // ── Transitions an administrator may not jump ──────────────────────────────
  {
    const issue = await makeIssue({ status: 'Reported' });
    const res = await statusChange(admin, issue, 'Resolved');
    check('Reported → Resolved is rejected', res.statusCode === 400 && codeOf(res) === 'INVALID_TRANSITION',
      `got ${res.statusCode} ${codeOf(res)}`);
    const after = await Issue.findById(issue._id);
    check('rejected transition leaves status untouched', after.status === 'Reported', after.status);
    check('rejected transition writes no timeline entry', after.timeline.length === 0, `${after.timeline.length} entries`);
    check('rejected transition writes no audit entry', after.auditTrail.length === 0, `${after.auditTrail.length} entries`);
  }
  {
    const issue = await makeIssue({ status: 'Reported' });
    const res = await statusChange(admin, issue, 'In Progress');
    check('Reported → In Progress is rejected (acknowledge first)',
      res.statusCode === 400 && codeOf(res) === 'INVALID_TRANSITION',
      `got ${res.statusCode} ${codeOf(res)}`);
  }
  {
    const issue = await makeIssue({ status: 'Acknowledged' });
    const res = await statusChange(admin, issue, 'Assigned');
    check('Acknowledged → Assigned without a contractor is rejected',
      res.statusCode === 400 && codeOf(res) === 'ASSIGNMENT_REQUIRED',
      `got ${res.statusCode} ${codeOf(res)}`);
  }
  {
    const issue = await makeIssue({ status: 'In Progress' });
    const res = await statusChange(admin, issue, 'Acknowledged');
    check('In Progress → Acknowledged (backwards) is rejected',
      res.statusCode === 400 && codeOf(res) === 'INVALID_TRANSITION',
      `got ${res.statusCode} ${codeOf(res)}`);
  }
  {
    const issue = await makeIssue({ status: 'In Progress' });
    const res = await statusChange(admin, issue, 'Resolved');
    check('Resolved without an after photo is rejected',
      res.statusCode === 400 && codeOf(res) === 'MISSING_RESOLUTION_PROOF',
      `got ${res.statusCode} ${codeOf(res)}`);
  }
  {
    const issue = await makeIssue({ status: 'Reported' });
    const res = await statusChange(admin, issue, 'Teleported');
    check('unknown status is rejected', res.statusCode === 400 && codeOf(res) === 'INVALID_STATUS',
      `got ${res.statusCode} ${codeOf(res)}`);
  }

  // ── The valid chain, end to end ────────────────────────────────────────────
  {
    const issue = await makeIssue({ status: 'Reported' });
    const ack = await statusChange(admin, issue, 'Acknowledged', { note: 'Reviewed' });
    const ackDoc = await Issue.findById(issue._id);
    check('Reported → Acknowledged is allowed', ack.statusCode === undefined && ackDoc.status === 'Acknowledged',
      `${ack.statusCode} ${ackDoc.status}`);
    check('response status matches stored status', ack.data?.status === ackDoc.status,
      `${ack.data?.status} vs ${ackDoc.status}`);

    // Government admin acting directly: recorded as the accountable officer.
    const started = await statusChange(admin, issue, 'In Progress');
    const startedDoc = await Issue.findById(issue._id);
    check('Acknowledged → In Progress is allowed without a contractor',
      startedDoc.status === 'In Progress', `${started.statusCode} ${startedDoc.status}`);
    check('acting officer is recorded when no contractor is assigned',
      !!startedDoc.officerInCharge?.name, JSON.stringify(startedDoc.officerInCharge));

    const resolved = await statusChange(admin, issue, 'Resolved', {
      resolutionReport: { afterPhotoUrl: 'https://cdn.test/after.jpg', description: 'Pothole filled' },
    });
    const resolvedDoc = await Issue.findById(issue._id);
    check('In Progress → Resolved is allowed with an after photo',
      resolvedDoc.status === 'Resolved', `${resolved.statusCode} ${resolvedDoc.status}`);
    check('resolution report is stored', resolvedDoc.resolutionReport?.afterPhotoUrl === 'https://cdn.test/after.jpg');
    check('resolution photo compatibility field is stored',
      resolvedDoc.resolutionPhotoUrl === 'https://cdn.test/after.jpg');
    check('resolution location is not enforced (office upload allowed)',
      resolvedDoc.status === 'Resolved');

    const closed = await statusChange(admin, issue, 'Verified/Closed');
    const closedDoc = await Issue.findById(issue._id);
    check('Resolved → Verified/Closed is allowed for the Zone Admin',
      closedDoc.status === 'Verified/Closed', `${closed.statusCode} ${closedDoc.status}`);
    check('closure is recorded on the timeline', closedDoc.timeline.some((t) => t.status === 'Verified/Closed'));
    check('closure is recorded on the audit trail',
      closedDoc.auditTrail.some((t) => t.action === 'status_change' && t.newValue === 'Verified/Closed'));
  }

  // ── Rework path from the verification queue ────────────────────────────────
  {
    const issue = await makeIssue({ status: 'Resolved' });
    const res = await statusChange(admin, issue, 'In Progress', { note: 'REWORK REQUIRED: debris not cleared' });
    const doc = await Issue.findById(issue._id);
    check('Resolved → In Progress (rework) is allowed', doc.status === 'In Progress',
      `${res.statusCode} ${doc.status}`);
  }
  {
    const issue = await makeIssue({ status: 'Acknowledged', wardId: WARD_A });
    const res = await statusChange(
      { ...actors.wardAdmin, department: 'Water / Sanitation' },
      issue,
      'In Progress',
    );
    check('Ward Admin from another department cannot change an issue (404)',
      res.statusCode === 404 && codeOf(res) === 'NOT_FOUND',
      `got ${res.statusCode} ${codeOf(res)}`);
  }

  // ── Who may verify and close ──────────────────────────────────────────────
  for (const [label, actor, issueOpts] of [
    ['city_admin', actors.cityAdmin, {}],
    ['ward_admin', actors.wardAdmin, { wardId: WARD_A }],
  ]) {
    // city_admin is city-scoped, ward_admin is ward-scoped: each must be able to
    // reach the issue (else the call 404s on scope before the authority rule).
    const issue = await makeIssue({ status: 'Resolved', ...issueOpts });
    const res = await statusChange(actor, issue, 'Verified/Closed');
    const doc = await Issue.findById(issue._id);
    check(`${label} cannot verify and close (Zone Admin only)`,
      res.statusCode === 403 && codeOf(res) === 'FORBIDDEN' && doc.status === 'Resolved',
      `got ${res.statusCode} ${codeOf(res)} status=${doc.status}`);
  }
  {
    // The contractor's scope (own assigned issues only) lets the call reach the
    // issue, so this exercises the verifier-authority rule rather than scope.
    const issue = await makeIssue({
      status: 'Resolved',
      assignedWorker: { name: contractorA.name, workerId: contractorA._id },
    });
    const res = await statusChange(actors.contractorA, issue, 'Verified/Closed');
    const doc = await Issue.findById(issue._id);
    check('the assigned contractor cannot verify their own work',
      res.statusCode === 403 && doc.status === 'Resolved',
      `got ${res.statusCode} ${codeOf(res)}`);
  }
  {
    const issue = await makeIssue({ status: 'Resolved' });
    const res = await statusChange(actors.citizen, issue, 'Verified/Closed');
    check('a non-reporter civilian cannot verify someone else\'s issue',
      res.statusCode === 403 && codeOf(res) === 'FORBIDDEN',
      `got ${res.statusCode} ${codeOf(res)}`);
  }

  // ── Zone isolation on both mutation endpoints ─────────────────────────────
  {
    const issue = await makeIssue({ status: 'Acknowledged' });
    const res = await statusChange(actors.zoneAdminB, issue, 'In Progress');
    const doc = await Issue.findById(issue._id);
    check('another zone\'s Zone Admin cannot change status (404, never 403)',
      res.statusCode === 404 && codeOf(res) === 'NOT_FOUND' && doc.status === 'Acknowledged',
      `got ${res.statusCode} ${codeOf(res)} status=${doc.status}`);
  }
  {
    const issue = await makeIssue({ status: 'Reported' });
    const res = await assign(actors.zoneAdminB, issue, { contractorId: String(contractorB._id) });
    const doc = await Issue.findById(issue._id);
    check('another zone\'s Zone Admin cannot assign (404)',
      res.statusCode === 404 && !doc.assignedWorker?.workerId,
      `got ${res.statusCode} ${doc.assignedWorker?.name}`);
  }
  {
    // A contractor only ever mutates the issue assigned to them.
    const issue = await makeIssue({ status: 'Acknowledged' });
    const res = await statusChange(actors.contractorA, issue, 'In Progress');
    check('a contractor cannot start an issue that is not assigned to them',
      res.statusCode === 404, `got ${res.statusCode} ${codeOf(res)}`);
  }

  // ── Assignment validation ─────────────────────────────────────────────────
  {
    const issue = await makeIssue({ status: 'Reported' });
    const res = await assign(admin, issue, {});
    check('assignment without contractorId is rejected',
      res.statusCode === 400 && codeOf(res) === 'MISSING_CONTRACTOR',
      `got ${res.statusCode} ${codeOf(res)}`);
  }
  {
    const issue = await makeIssue({ status: 'Reported' });
    const res = await assign(admin, issue, { contractorId: 'not-an-object-id' });
    check('malformed contractorId is rejected (no 500)',
      res.statusCode === 400 && codeOf(res) === 'INVALID_CONTRACTOR',
      `got ${res.statusCode} ${codeOf(res)}`);
  }
  {
    const issue = await makeIssue({ status: 'Reported' });
    const res = await assign(admin, issue, { contractorId: String(new mongoose.Types.ObjectId()) });
    check('unknown contractorId is rejected',
      res.statusCode === 404 && codeOf(res) === 'CONTRACTOR_NOT_FOUND',
      `got ${res.statusCode} ${codeOf(res)}`);
  }
  {
    const issue = await makeIssue({ status: 'Reported' });
    const res = await assign(admin, issue, { contractorId: String(zoneAdminAId) });
    check('a non-contractor account cannot be assigned',
      res.statusCode === 404 && codeOf(res) === 'CONTRACTOR_NOT_FOUND',
      `got ${res.statusCode} ${codeOf(res)}`);
  }
  {
    const issue = await makeIssue({ status: 'Reported' });
    const res = await assign(admin, issue, { contractorId: String(inactiveContractor._id) });
    check('a deactivated contractor cannot be assigned',
      res.statusCode === 400 && codeOf(res) === 'CONTRACTOR_INACTIVE',
      `got ${res.statusCode} ${codeOf(res)}`);
  }
  {
    const issue = await makeIssue({ status: 'Reported' });
    const res = await assign(admin, issue, { contractorId: String(contractorB._id) });
    check('a contractor registered for another zone cannot be assigned',
      res.statusCode === 403 && codeOf(res) === 'CONTRACTOR_OUT_OF_SCOPE',
      `got ${res.statusCode} ${codeOf(res)}`);
  }
  {
    // The stored assignment comes from the roster, never from client text.
    const issue = await makeIssue({ status: 'Reported' });
    const res = await assign(admin, issue, {
      contractorId: String(contractorA._id),
      contractorName: 'Injected Name',
      contractorContact: '0000000000',
    });
    const doc = await Issue.findById(issue._id);
    check('valid assignment is accepted', res.statusCode === undefined, `${res.statusCode} ${codeOf(res)}`);
    check('assignment stores the contractor link',
      String(doc.assignedWorker?.workerId) === String(contractorA._id), String(doc.assignedWorker?.workerId));
    check('assignment ignores client-supplied name/contact',
      doc.assignedWorker?.name === contractorA.name && doc.assignedWorker?.contact === contractorA.phone,
      `${doc.assignedWorker?.name} / ${doc.assignedWorker?.contact}`);
    check('assigning a Reported issue moves it to Assigned', doc.status === 'Assigned', doc.status);
    check('assignment is recorded on the audit trail',
      doc.auditTrail.some((t) => t.action === 'worker_assigned') &&
      doc.auditTrail.some((t) => t.action === 'status_change' && t.newValue === 'Assigned'));
  }
  {
    // Reassignment keeps the lifecycle position and logs the handover.
    const issue = await makeIssue({ status: 'Acknowledged' });
    const first = await makeAdmin('contractor', { zoneIds: [ZONE_A], cityId: CITY, phone: '9000000009' });
    await assign(admin, issue, { contractorId: String(first._id) });
    const afterFirst = await Issue.findById(issue._id);
    await assign(admin, issue, { contractorId: String(contractorA._id) });
    const afterSecond = await Issue.findById(issue._id);
    check('first assignment moved the issue to Assigned', afterFirst.status === 'Assigned', afterFirst.status);
    check('reassignment updates the stored contractor',
      String(afterSecond.assignedWorker?.workerId) === String(contractorA._id),
      String(afterSecond.assignedWorker?.workerId));
    check('reassignment keeps the lifecycle status',
      afterSecond.status === afterFirst.status, `${afterSecond.status} vs ${afterFirst.status}`);
    const handover = afterSecond.auditTrail.filter((t) => t.action === 'worker_assigned').pop();
    check('reassignment logs who held the issue before',
      handover?.oldValue === first.name && handover?.newValue === contractorA.name,
      `${handover?.oldValue} → ${handover?.newValue}`);
  }

  // ── Shared map ↔ backend agreement ────────────────────────────────────────
  {
    const issue = await makeIssue({ status: 'In Progress', assignedWorker: { name: contractorA.name, workerId: contractorA._id } });
    const res = await statusChange(actors.contractorA, issue, 'Resolved', {});
    check('contractor on their own assigned issue still needs an after photo',
      res.statusCode === 400 && codeOf(res) === 'MISSING_RESOLUTION_PROOF',
      `got ${res.statusCode} ${codeOf(res)}`);
    const ok = await statusChange(actors.contractorA, issue, 'Resolved', {
      resolutionReport: { afterPhotoUrl: 'https://cdn.test/after.jpg' },
    });
    const doc = await Issue.findById(issue._id);
    check('the assigned contractor can resolve their own issue',
      doc.status === 'Resolved', `${ok.statusCode} ${doc.status}`);
    check('every status in the lifecycle has a transition rule',
      ['Reported', 'Acknowledged', 'Assigned', 'In Progress', 'Resolved', 'Verified/Closed', 'Flagged']
        .every((s) => Array.isArray(STATUS_TRANSITIONS[s])));
  }
}

(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  try {
    await seed();
    await run();
  } catch (err) {
    failed++;
    console.log(`  FAIL  unexpected error — ${err.stack}`);
  } finally {
    console.log(`\nissueWorkflow: ${passed} passed, ${failed} failed`);
    // logAudit is fire-and-forget by design; give it a tick before the socket closes.
    await new Promise((resolve) => setTimeout(resolve, 300));
    await mongoose.disconnect();
    await mongoServer.stop();
    process.exit(failed ? 1 : 0);
  }
})();
