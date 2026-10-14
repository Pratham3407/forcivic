const { ROLES } = require('../../shared/constants');

// Administrative roles that get server-side scope enforcement on issue queries.
const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.CITY_ADMIN, ROLES.DISTRICT_ADMIN, ROLES.WARD_ADMIN];

// Roles that are scope-governed on issue reads. Workers join this set: the
// worker-login tab of the admin portal is NOT the public feed — a worker only
// ever sees their own zone (or their own assigned issues when scopeless).
const SCOPED_ROLES = [...ADMIN_ROLES, ROLES.CONTRACTOR];

// Role -> Mongo scope filter for an authenticated account. An EMPTY object
// returned here means "no usable scope" — callers must treat any requested
// resource as 404 (this is the cross-scope-hides-everything rule, never 403,
// so an attacker can't even learn that another scope exists).
//
//   super_admin    -> stateCode        (state-wide, provisioning-only)
//   city_admin     -> { cityId }       (city scope)
//   district_admin -> { zoneId }       ("Zone Admin")
//                   -> $geoWithin on the legacy assignedArea polygon when no
//                      zoneId is set yet (pre-Phase-2 seeded admins)
//   contractor     -> { zoneId } when present, else their own assigned-issue
//                      surface, NOT the public feed
//   civilian       -> {} (no administrative scope; public feed, filters by
//                      pincode in the app)
function scopeFilterQuery(user) {
  if (!user) return {};
  switch (user.role) {
    case ROLES.SUPER_ADMIN:
      return user.stateCode ? { stateCode: user.stateCode } : {};
    case ROLES.CITY_ADMIN:
      if (!user.cityId) return {};
      if (user.assignedAreaGeo) {
        return {
          $or: [
            { cityId: user.cityId },
            {
              'location.coordinates': {
                $geoWithin: { $geometry: user.assignedAreaGeo },
              },
            }
          ]
        };
      }
      return { cityId: user.cityId };
    case ROLES.DISTRICT_ADMIN:
      if (user.zoneId) return { zoneId: user.zoneId };
      if (user.assignedAreaGeo) {
        return {
          'location.coordinates': {
            $geoWithin: { $geometry: user.assignedAreaGeo },
          },
        };
      }
      return {};
    case ROLES.WARD_ADMIN:
      return user.wardId && user.department
        ? { wardId: user.wardId, department: user.department }
        : {};
    case ROLES.CONTRACTOR:
      return { 'assignedWorker.workerId': user.id };
    default:
      return {};
  }
}

// Merge an account's scope into an existing issue query. Returns null when the
// authenticated caller has no usable scope (caller should 404), the untouched
// query when the caller is not scope-governed (civilians/public).
function applyIssueScope(user, query = {}) {
  if (!user || !SCOPED_ROLES.includes(user.role)) {
    return query;
  }
  const scope = scopeFilterQuery(user);
  if (Object.keys(scope).length === 0) {
    return null;
  }
  return { $and: [scope, query] };
}

// Can a contractor account legitimately be dispatched to this issue? A
// contractor carries its own coverage — `zoneIds` (multi-zone capable) or a
// legacy single `zoneId` — plus a `cityId`. Only an EXPLICIT mismatch blocks the
// dispatch (a contractor with no coverage recorded is not assumed to be out of
// scope), so assignment is tightened without breaking legacy rosters.
function contractorCoversIssue(contractor, issue) {
  if (!contractor || !issue) return false;

  const issueZone = issue.zoneId ? String(issue.zoneId) : '';
  const contractorZones = [
    ...(Array.isArray(contractor.zoneIds) ? contractor.zoneIds : []),
    contractor.zoneId,
  ]
    .filter(Boolean)
    .map(String);

  if (issueZone && contractorZones.length > 0 && !contractorZones.includes(issueZone)) {
    return false;
  }

  const issueCity = issue.cityId ? String(issue.cityId) : '';
  if (issueCity && contractor.cityId && String(contractor.cityId) !== issueCity) {
    return false;
  }

  return true;
}

module.exports = { scopeFilterQuery, applyIssueScope, contractorCoversIssue, ADMIN_ROLES };