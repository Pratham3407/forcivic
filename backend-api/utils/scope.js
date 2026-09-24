const { ROLES } = require('../../shared/constants');

// Administrative roles that get server-side scope enforcement on issue queries.
const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.CITY_ADMIN, ROLES.DISTRICT_ADMIN];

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
//   worker         -> zoneId when present (workers otherwise use their own
//                      assigned-issue surface, not the public feed)
//   civilian       -> {} (no administrative scope; public feed, filters by
//                      pincode in the app)
function scopeFilterQuery(user) {
  if (!user) return {};
  switch (user.role) {
    case ROLES.SUPER_ADMIN:
      return user.stateCode ? { stateCode: user.stateCode } : {};
    case ROLES.CITY_ADMIN:
      return user.cityId ? { cityId: user.cityId } : {};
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
    case ROLES.WORKER:
      return user.zoneId ? { zoneId: user.zoneId } : {};
    default:
      return {};
  }
}

// Merge an admin account's scope into an existing issue query. Returns null
// when the authenticated admin has no usable scope (caller should 404), the
// untouched query when the caller is not scope-governed (civilians/public).
function applyIssueScope(user, query = {}) {
  if (!user || !ADMIN_ROLES.includes(user.role)) {
    return query;
  }
  const scope = scopeFilterQuery(user);
  if (Object.keys(scope).length === 0) {
    return null;
  }
  return { $and: [scope, query] };
}

module.exports = { scopeFilterQuery, applyIssueScope, ADMIN_ROLES };