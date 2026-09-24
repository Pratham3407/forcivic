const path = require('path');
const dotenv = require('dotenv');
const connectDB = require('../config/db');
const Issue = require('../models/Issue');
const Worker = require('../models/Worker');
const Admin = require('../models/Admin');
const { routeIssueToTier } = require('../utils/issueRouting');

// Additive, idempotent Phase 2 backfill:
//   1. Issues lacking denormalized scope -> derive state/stateCode/city/cityId/
//      zoneId/routingStatus from their stored coordinates + pincode (geo route:
//      zone boundary -> nearest zone -> pincode state/city -> unrouted).
//   2. Workers lacking scope -> inherit stateCode/cityId/zoneId from their
//      zoneAdminId admin.
//   3. Legacy district admins with a GeoJSON assignedArea polygon KEEP it (the
//      scope filter already falls back to it); their zoneId is deliberately not
//      guessed here.
// Never deletes or overwrites an existing value; safe to re-run.

async function backfillIssueScope() {
  let issuesUpdated = 0;
  let issuesSkipped = 0;
  const cursor = Issue.find({
    $or: [{ stateCode: { $in: ['', null] } }, { routingStatus: { $in: ['', null] } }],
  }).cursor();
  for (let issue = await cursor.next(); issue; issue = await cursor.next()) {
    const coords = issue.location && issue.location.coordinates && Array.isArray(issue.location.coordinates)
      ? issue.location.coordinates
      : null;
    const routing = await routeIssueToTier({
      pincode: issue.pincode,
      longitude: coords ? coords[0] : undefined,
      latitude: coords ? coords[1] : undefined,
    });
    const patch = {
      state: routing.state,
      stateCode: routing.stateCode,
      city: routing.city,
      cityId: routing.cityId,
      zoneId: routing.zoneId,
      routingStatus: routing.routingStatus,
    };
    if (!routing.stateCode && !issue.stateCode) {
      issuesSkipped += 1;
      continue;
    }
    const exists = await Issue.exists({ _id: issue._id, stateCode: { $nin: ['', null] }, routingStatus: { $nin: ['', null] } });
    if (exists) {
      issuesSkipped += 1;
      continue;
    }
    await Issue.updateOne({ _id: issue._id }, { $set: patch });
    issuesUpdated += 1;
  }
  return { issuesUpdated, issuesSkipped };
}

async function backfillWorkerScope() {
  let workersUpdated = 0;
  const workers = await Worker.find({ $or: [{ stateCode: { $in: ['', null] } }, { zoneId: null }] }).select('zoneAdminId stateCode cityId zoneId');
  for (const worker of workers) {
    const zoneAdmin = worker.zoneAdminId
      ? await Admin.findById(worker.zoneAdminId).select('stateCode cityId zoneId').lean()
      : null;
    // A legacy admin that never got Phase 2 scope fields has nothing to
    // inherit; skip (and stay skipped) instead of counting a no-op write.
    if (!zoneAdmin || (!zoneAdmin.stateCode && !zoneAdmin.cityId && !zoneAdmin.zoneId)) continue;
    const next = {
      stateCode: zoneAdmin.stateCode || worker.stateCode || '',
      cityId: zoneAdmin.cityId || worker.cityId || null,
      zoneId: zoneAdmin.zoneId || worker.zoneId || null,
    };
    const unchanged =
      next.stateCode === (worker.stateCode || '') &&
      String(next.cityId) === String(worker.cityId || null) &&
      String(next.zoneId) === String(worker.zoneId || null);
    if (unchanged) continue;
    await Worker.updateOne({ _id: worker._id }, { $set: next });
    workersUpdated += 1;
  }
  return workersUpdated;
}

async function main() {
  await connectDB();
  const scopes = await backfillIssueScope();
  const workers = await backfillWorkerScope();
  console.log(
    `[backfill-issue-scope] issues updated=${scopes.issuesUpdated} skipped=${scopes.issuesSkipped}; workers updated=${workers}.`
  );
  process.exit(0);
}

if (require.main === module) {
  dotenv.config({ path: path.join(__dirname, '..', '.env') });
  main().catch((err) => {
    console.error('[backfill-issue-scope] failed:', err.message);
    process.exit(1);
  });
}

module.exports = { backfillIssueScope, backfillWorkerScope };