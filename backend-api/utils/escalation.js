const Setting = require('../models/Setting');
const { ESCALATION } = require('../../shared/constants');

// Escalation engine (Phase 2 RBAC). Defaults come from the `escalation.defaults`
// Setting doc (upserted by seedData); when absent, shared/constants ESCALATION
// is the source of truth. Timestamps are compared in UTC.
//
// Administrative tiers (escalationLevel): 0 = zone (district_admin owns the
// issue), 1 = city_admin, 2 = super_admin.
//
// Rules (see shared/constants ESCALATION):
//   R1. Critical issue (priorityScore >= CRITICAL_PRIORITY) unresolved for
//       CRITICAL_UNRESOLVED_HOURS        -> super_admin
//   R2. Reopened >= ZONE_REOPEN_THRESHOLD -> city_admin   (zone level only)
//   R3. Zone-level SLA breach             -> city_admin   (zone level only)
//   R4. At city_admin, SLA breach still unresolved past the CITY_BREACH_GRACE_HOURS
//       grace window                      -> super_admin
//   R5. At city_admin, no admin action for CITY_INACTION_HOURS
//                                         -> super_admin

const OPEN_STATUSES = ['Reported', 'Acknowledged', 'Assigned', 'In Progress'];

const HOUR_MS = 60 * 60 * 1000;

async function getEscalationConfig() {
  try {
    const doc = await Setting.findOne({ key: 'escalation.defaults' }).lean();
    if (doc && doc.value && typeof doc.value === 'object') {
      return { ...ESCALATION, ...doc.value };
    }
  } catch {
    // fall through to constants below
  }
  return { ...ESCALATION };
}

function createdAtMs(issue) {
  const ts = issue.createdAt || issue.reportedAt;
  try {
    const d = new Date(ts).getTime();
    return Number.isFinite(d) ? d : Date.now();
  } catch {
    return Date.now();
  }
}

function lastAdminActionMs(issue) {
  const ts = issue.lastAdminActionAt || issue.createdAt;
  try {
    const d = new Date(ts).getTime();
    return Number.isFinite(d) ? d : createdAtMs(issue);
  } catch {
    return createdAtMs(issue);
  }
}

// Pure decision: return { escalateTo, reason, level } if the issue must be
// escalated now, else null. `issue` may be a plain lean document.
function decideEscalation(issue, cfg) {
  if (!issue || !OPEN_STATUSES.includes(issue.status)) return null;

  const now = Date.now();
  const level = issue.escalationLevel || 0;
  const priority = Number(issue.priorityScore || 0);
  const reopenCount = issue.reopenCount || 0;

  // R1 — critical unresolved too long -> super_admin (any level, idempotent)
  if (
    priority >= (cfg.CRITICAL_PRIORITY ?? 4.5) &&
    now - createdAtMs(issue) >= (cfg.CRITICAL_UNRESOLVED_HOURS ?? 12) * HOUR_MS
  ) {
    if (level < 2) return { escalateTo: 'super_admin', reason: 'critical_unresolved', level: 2 };
    return null;
  }

  // R2 / R3 — zone level problems -> city_admin
  if (level < 1) {
    if (reopenCount >= (cfg.ZONE_REOPEN_THRESHOLD ?? 2)) {
      return { escalateTo: 'city_admin', reason: 'reopened_often', level: 1 };
    }
    if (issue.slaBreached) {
      return { escalateTo: 'city_admin', reason: 'zone_sla_breach', level: 1 };
    }
    return null;
  }

  // R4 / R5 — already with city_admin and still stuck -> super_admin
  if (level === 1) {
    const escalatedMs = new Date(issue.escalatedAt).getTime();
    const escalatedAt = Number.isFinite(escalatedMs) ? escalatedMs : createdAtMs(issue);

    if (
      issue.slaBreached &&
      now - escalatedAt >= (cfg.CITY_BREACH_GRACE_HOURS ?? 24) * HOUR_MS
    ) {
      return { escalateTo: 'super_admin', reason: 'city_sla_breach_grace', level: 2 };
    }
    if (now - lastAdminActionMs(issue) >= (cfg.CITY_INACTION_HOURS ?? 24) * HOUR_MS) {
      return { escalateTo: 'super_admin', reason: 'city_no_action', level: 2 };
    }
  }

  return null;
}

module.exports = { decideEscalation, getEscalationConfig, OPEN_STATUSES, HOUR_MS };