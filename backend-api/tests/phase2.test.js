// Phase 2 RBAC & geo-routing tests (multi-state/multi-city domain).
//   Group 1 (pure, offline)   : scopeFilterQuery + applyIssueScope + decid
//                               eEscalation rules R1–R5.
//   Group 2 (in-memory Mongo) : routeIssueToTier (zone boundary → nearest →
//                               pincode → unrouted) + applyEscalation
//                               persistence + getEscalationConfig Setting.
//   node tests/phase2.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const {
  scopeFilterQuery,
  applyIssueScope,
  ADMIN_ROLES,
} = require('../utils/scope');
const { decideEscalation } = require('../utils/escalation');

async function runPureScopeTests() {
  // super_admin → stateCode
  assert.deepStrictEqual(
    scopeFilterQuery({ role: 'super_admin', stateCode: 'JH', cityId: null, zoneId: null }),
    { stateCode: 'JH' }
  );
  // super_admin without stateCode → no scope
  assert.deepStrictEqual(scopeFilterQuery({ role: 'super_admin', stateCode: '' }), {});
  // city_admin → cityId
  assert.deepStrictEqual(
    scopeFilterQuery({ role: 'city_admin', cityId: 'abc', zoneId: null }),
    { cityId: 'abc' }
  );
  // district_admin → zoneId (new posture)
  assert.deepStrictEqual(
    scopeFilterQuery({ role: 'district_admin', zoneId: 'z1', assignedAreaGeo: undefined }),
    { zoneId: 'z1' }
  );
  // district_admin legacy polygon fallback
  const legacy = scopeFilterQuery({
    role: 'district_admin',
    zoneId: null,
    assignedAreaGeo: { type: 'Polygon', coordinates: [[[85, 23], [86, 23], [86, 24], [85, 24], [85, 23]]] },
  });
  assert.ok(legacy['location.coordinates'] && legacy['location.coordinates'].$geoWithin);
  // contractor → their own assigned-issue surface
  assert.deepStrictEqual(
    scopeFilterQuery({ role: 'contractor', zoneId: 'z1', id: 'W1' }),
    { 'assignedWorker.workerId': 'W1' }
  );
  // civilian → no administrative scope
  assert.deepStrictEqual(scopeFilterQuery({ role: 'civilian' }), {});
  // anonymous → {}
  assert.deepStrictEqual(scopeFilterQuery(null), {});

  // applyIssueScope: civilians/public query pass through untouched
  const base = { pincode: '834001' };
  assert.deepStrictEqual(applyIssueScope(null, base), base);
  assert.deepStrictEqual(applyIssueScope({ role: 'civilian' }, base), base);
  // scoped admin keeps both scope + base under $and
  const merged = applyIssueScope({ role: 'city_admin', cityId: 'abc' }, base);
  assert.ok(merged.$and && merged.$and.length === 2);
  // scoped admin with no usable scope → null (cross-scope rule ⇒ 404)
  assert.strictEqual(applyIssueScope({ role: 'city_admin', cityId: null }, base), null);
  assert.strictEqual(applyIssueScope({ role: 'district_admin', zoneId: null }, base), null);
  assert.strictEqual(applyIssueScope({ role: 'super_admin', stateCode: '' }, base), null);

  assert.deepStrictEqual(ADMIN_ROLES, ['super_admin', 'city_admin', 'district_admin', 'ward_admin']);
}

async function runPureEscalationTests() {
  const cfg = {
    ZONE_REOPEN_THRESHOLD: 2,
    CRITICAL_PRIORITY: 4.5,
    CRITICAL_UNRESOLVED_HOURS: 12,
    CITY_BREACH_GRACE_HOURS: 24,
    CITY_INACTION_HOURS: 24,
  };
  const open = (over) => ({
    status: 'Reported',
    createdAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    priorityScore: 3.0,
    reopenCount: 0,
    slaBreached: false,
    escalationLevel: 0,
    escalatedAt: null,
    lastAdminActionAt: null,
    ...over,
  });

  // R2 — reopen threshold at zone level → city_admin
  assert.deepStrictEqual(
    decideEscalation(open({ reopenCount: 2 }), cfg).escalateTo,
    'city_admin'
  );
  // just below threshold → null
  assert.strictEqual(decideEscalation(open({ reopenCount: 1 }), cfg), null);
  // R3 — zone SLA breach → city_admin
  assert.deepStrictEqual(
    decideEscalation(open({ slaBreached: true }), cfg).escalateTo,
    'city_admin'
  );
  // R1 — critical unresolved past 12h → super_admin (even at zone level)
  assert.deepStrictEqual(
    decideEscalation(
      open({ priorityScore: 5.0, createdAt: new Date(Date.now() - 13 * 60 * 60 * 1000).toISOString() }),
      cfg
    ).escalateTo,
    'super_admin'
  );
  // critical but too fresh → null at level 0 with no breach
  assert.strictEqual(decideEscalation(open({ priorityScore: 5.0 }), cfg), null);
  // R4 — already at city, breached + past grace → super_admin
  const atCityStuck = open({
    escalationLevel: 1,
    escalatedTo: 'city_admin',
    escalatedAt: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
    slaBreached: true,
  });
  assert.deepStrictEqual(decideEscalation(atCityStuck, cfg).escalateTo, 'super_admin');
  // R5 — already at city, no admin action for 24h → super_admin
  const atCityIdle = open({
    escalationLevel: 1,
    escalatedTo: 'city_admin',
    escalatedAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    lastAdminActionAt: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
    slaBreached: false,
  });
  assert.deepStrictEqual(decideEscalation(atCityIdle, cfg).escalateTo, 'super_admin');
  // recent admin action rescues R5
  const atCityFresh = open({
    escalationLevel: 1,
    escalatedTo: 'city_admin',
    escalatedAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    lastAdminActionAt: new Date(Date.now() - 1000).toISOString(),
    slaBreached: false,
  });
  assert.strictEqual(decideEscalation(atCityFresh, cfg), null);
  // resolved issues never escalate
  assert.strictEqual(decideEscalation(open({ status: 'Resolved' }), cfg), null);
  assert.strictEqual(decideEscalation(open({ status: 'Verified/Closed' }), cfg), null);
}

async function runDbRoutingTests() {
  // Never write to the real backend-api/data/pincodes.json from tests; route
  // pincode-based tiers through injected `pincodeRecord` overrides instead.
  const os = require('os');
  process.env.PINCODE_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'forcivic-pincode-cache-'));

  const mongoose = require('mongoose');
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const mongod = await MongoMemoryServer.create();
  try {
    await mongoose.connect(mongod.getUri());

    // Seed the domain: Jharkhand → Ranchi → one polygon zone around 85.325, 23.37.
    // stateCode is the canonical 2-letter State.code everywhere (accounts,
    // zones, cities, issues), while State.name is the display name.
    const State = require('../models/State');
    const City = require('../models/City');
    const Zone = require('../models/Zone');
    const state = await State.create({ code: 'JH', name: 'Jharkhand' });
    const gujarat = await State.create({ code: 'GJ', name: 'Gujarat' });
    const city = await City.create({ name: 'Ranchi', stateCode: 'JH' });
    // A small square around Ranchi main road.
    await Zone.create({
      name: 'Ranchi Zone 1',
      cityId: city._id,
      stateCode: 'JH',
      boundary: {
        type: 'Polygon',
        coordinates: [[[85.3, 23.35], [85.35, 23.35], [85.35, 23.4], [85.3, 23.4], [85.3, 23.35]]],
      },
      center: [85.325, 23.37],
      department: 'Municipal Corporation',
    });
    const secondCity = await City.create({
      name: 'Nadiad',
      stateCode: 'GJ',
      boundary: {
        type: 'Polygon',
        coordinates: [[[72.9, 22.6], [73.2, 22.6], [73.2, 22.9], [72.9, 22.9], [72.9, 22.6]]],
      },
      isActive: true,
    });
    await Zone.create({
      name: 'Nadiad Zone 1',
      cityId: secondCity._id,
      stateCode: 'GJ',
      boundary: {
        type: 'Polygon',
        coordinates: [[[73.02, 22.72], [73.06, 22.72], [73.06, 22.76], [73.02, 22.76], [73.02, 22.72]]],
      },
      center: [73.04, 22.74],
      department: 'Municipal Corporation',
    });
    const nearbyCity = await City.create({
      name: 'Nearby City',
      stateCode: 'GJ',
      boundary: {
        type: 'Polygon',
        coordinates: [[[73.30, 22.70], [73.31, 22.70], [73.31, 22.71], [73.30, 22.71], [73.30, 22.70]]],
      },
      isActive: true,
    });
    await Zone.create({
      name: 'Nearby City Zone',
      cityId: nearbyCity._id,
      stateCode: 'GJ',
      boundary: {
        type: 'Polygon',
        coordinates: [[[73.30, 22.70], [73.31, 22.70], [73.31, 22.71], [73.30, 22.71], [73.30, 22.70]]],
      },
      center: [73.305, 22.705],
      isActive: true,
    });
    await Zone.create({
      name: 'Inactive Zone',
      cityId: nearbyCity._id,
      stateCode: 'GJ',
      boundary: {
        type: 'Polygon',
        coordinates: [[[73.20, 22.80], [73.21, 22.80], [73.21, 22.81], [73.20, 22.81], [73.20, 22.80]]],
      },
      center: [73.205, 22.805],
      isActive: false,
    });
    await Zone.syncIndexes();

    const { routeIssueToTier } = require('../utils/issueRouting');

    const ranchiRecord = { pincode: '834001', state: 'Jharkhand', city: 'Ranchi' };

    // Inside the polygon → routed, full scope.
    const routed = await routeIssueToTier({ pincode: '834001', longitude: 85.325, latitude: 23.37 });
    assert.strictEqual(routed.routingStatus, 'routed');
    assert.strictEqual(routed.stateCode, 'JH');
    assert.strictEqual(routed.city, 'Ranchi');
    assert.ok(routed.zoneId);
    assert.ok(routed.cityId);

    // A point in another city's boundary must never be claimed by a nearby
    // zone from the first city.
    const nadiad = await routeIssueToTier({
      pincode: '387001',
      longitude: 73.1,
      latitude: 22.8,
      pincodeRecord: { state: 'Gujarat', city: 'Nadiad' },
    });
    assert.strictEqual(nadiad.city, 'Nadiad');
    assert.strictEqual(String(nadiad.cityId), String(secondCity._id));
    assert.ok(['routed', 'nearest'].includes(nadiad.routingStatus));
    assert.ok(nadiad.zoneId);

    const nadiadZonePoint = await routeIssueToTier({
      pincode: '387001',
      longitude: 73.04,
      latitude: 22.74,
      pincodeRecord: { state: 'Gujarat', city: 'Nadiad' },
    });
    assert.strictEqual(nadiadZonePoint.city, 'Nadiad');
    assert.strictEqual(String(nadiadZonePoint.cityId), String(secondCity._id));
    assert.strictEqual(nadiadZonePoint.routingStatus, 'routed');
    assert.ok(nadiadZonePoint.zoneId);

    // A point outside all city boundaries must not be assigned to a nearby
    // zone from another city merely because its center is within 25 km.
    const outsideCityNearZone = await routeIssueToTier({
      pincode: '387001',
      longitude: 73.25,
      latitude: 22.705,
      pincodeRecord: { state: 'Gujarat', city: 'Nadiad' },
    });
    assert.strictEqual(outsideCityNearZone.routingStatus, 'geolocated');
    assert.strictEqual(outsideCityNearZone.zoneId, null);

    // Inactive zones are excluded from exact routing and nearest routing.
    const inactiveZonePoint = await routeIssueToTier({
      pincode: '387001',
      longitude: 73.205,
      latitude: 22.805,
      pincodeRecord: { state: 'Gujarat', city: 'Nadiad' },
    });
    assert.strictEqual(inactiveZonePoint.routingStatus, 'geolocated');
    assert.strictEqual(inactiveZonePoint.zoneId, null);

    // A manually drawn/stale city boundary must not hide a point that is
    // inside the authoritative zone boundary.
    await City.updateOne({ _id: secondCity._id }, {
      $set: {
        boundary: {
          type: 'Polygon',
          coordinates: [[[73.2, 22.9], [73.3, 22.9], [73.3, 23.0], [73.2, 23.0], [73.2, 22.9]]],
        },
      },
    });
    const zoneOutsideCityBoundary = await routeIssueToTier({
      pincode: '387001',
      longitude: 73.04,
      latitude: 22.74,
      pincodeRecord: { state: 'Gujarat', city: 'Nadiad' },
    });
    assert.strictEqual(zoneOutsideCityBoundary.routingStatus, 'routed');
    assert.strictEqual(String(zoneOutsideCityBoundary.zoneId), String(nadiadZonePoint.zoneId));

    // A point inside a city but outside its exact zone polygon should still
    // prefer the nearest zone over city-only routing.
    await City.updateOne({ _id: city._id }, {
      $set: {
        boundary: {
          type: 'Polygon',
          coordinates: [[[85.2, 23.3], [85.5, 23.3], [85.5, 23.5], [85.2, 23.5], [85.2, 23.3]]],
        },
        isActive: true,
      },
    });
    const nearGap = await routeIssueToTier({
      pincode: '834001',
      longitude: 85.4,
      latitude: 23.37,
    });
    assert.strictEqual(nearGap.routingStatus, 'nearest');
    assert.ok(nearGap.zoneId);

    // Far outside (Gujarat) with no nearer zone → pincode fallback → geolocated.
    const far = await routeIssueToTier({
      pincode: '834001',
      longitude: 72.9,
      latitude: 23.0,
      pincodeRecord: ranchiRecord,
    });
    assert.strictEqual(far.routingStatus, 'geolocated');
    assert.strictEqual(far.stateCode, 'JH');
    assert.strictEqual(far.city, 'Ranchi');

    // No coords, unresolvable pincode → unrouted (empty record = no tier).
    const unrouted = await routeIssueToTier({ pincode: '999999', pincodeRecord: {} });
    assert.strictEqual(unrouted.routingStatus, 'unrouted');
    assert.strictEqual(unrouted.stateCode, '');
    assert.strictEqual(unrouted.zoneId, null);

    // Explicit pincodeRecord override elsewhere in India.
    const injected = await routeIssueToTier({
      pincode: '380001',
      pincodeRecord: { pincode: '380001', state: 'Gujarat', city: 'Ahmedabad' },
    });
    assert.strictEqual(injected.routingStatus, 'geolocated');
    assert.strictEqual(injected.stateCode, 'GJ');
    assert.strictEqual(injected.city, 'Ahmedabad');

    // applyEscalation persists fields.
    const { applyEscalation } = require('../cron/slaChecker');
    const Issue = require('../models/Issue');
    const issue = await Issue.create({
      ticketId: 'TKT-TEST-000001',
      title: 'Escalation test',
      description: 't',
      category: 'Roads & Infrastructure',
      categoryId: 'roads_infra',
      locationName: 'Test location',
      department: 'Municipal Corporation',
      pincode: '834001',
      location: { type: 'Point', coordinates: [85.325, 23.37] },
      status: 'Reported',
      priorityScore: 5.0,
      slaHoursTotal: 48,
      slaHoursRemaining: 48,
      reportedAt: new Date(Date.now() - 13 * 60 * 60 * 1000).toISOString(),
      reportedBy: { name: 'T', pincode: '834001' },
      timeline: [],
      auditTrail: [],
    });
    const decision = decideEscalation(
      {
        status: issue.status,
        // Mongoose just created this doc, so timestamps.setCreatedAt is "now";
        // hand the engine the real report time (the cron reads createdAt, which
        // in production tracks the original report).
        createdAt: new Date(Date.now() - 13 * 60 * 60 * 1000).toISOString(),
        priorityScore: issue.priorityScore,
        reopenCount: issue.reopenCount,
        slaBreached: false,
        escalationLevel: issue.escalationLevel,
        escalatedAt: issue.escalatedAt,
        lastAdminActionAt: null,
      },
      { ZONE_REOPEN_THRESHOLD: 2, CRITICAL_PRIORITY: 4.5, CRITICAL_UNRESOLVED_HOURS: 12, CITY_BREACH_GRACE_HOURS: 24, CITY_INACTION_HOURS: 24 }
    );
    assert.strictEqual(decision.escalateTo, 'super_admin');
    const applied = await applyEscalation(issue, decision, null);
    assert.strictEqual(applied, true);
    const reloaded = await Issue.findById(issue._id).lean();
    assert.strictEqual(reloaded.escalatedTo, 'super_admin');
    assert.strictEqual(reloaded.escalationLevel, 2);
    assert.ok(reloaded.escalatedAt);
    assert.ok(reloaded.auditTrail.some((a) => a.action === 'escalated'));

    // getEscalationConfig consults the Setting doc and falls back to constants.
    const { getEscalationConfig, ...escalationUtil } = require('../utils/escalation');
    const Setting = require('../models/Setting');
    await Setting.findOneAndUpdate(
      { key: 'escalation.defaults' },
      { $set: { value: { ZONE_REOPEN_THRESHOLD: 9 } } },
      { upsert: true }
    );
    const cfg = await getEscalationConfig();
    assert.strictEqual(cfg.ZONE_REOPEN_THRESHOLD, 9);
    // A rule not in the doc inherits the shared default.
    assert.strictEqual(cfg.CITY_INACTION_HOURS, 24);
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

(async () => {
  await runPureScopeTests();
  console.log('phase2 pure scope: OK');
  await runPureEscalationTests();
  console.log('phase2 pure escalation: OK');
  await runDbRoutingTests();
  console.log('phase2 db routing+escalation: OK');
  console.log('ALL PHASE 2 CHECKS PASSED');
  process.exit(0);
})().catch((err) => {
  console.error('PHASE 2 TEST FAILURE:', err.message);
  process.exit(1);
});