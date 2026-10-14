// AUTO-GENERATED from /shared/constants.js — do NOT edit by hand.
// Regenerate from the repo root with:
//   node scripts/sync-shared-constants.js
// (CI also runs that with --check so a hand-edit fails the build.)
// Values mirror the canonical CommonJS copy exactly; only FLAG_REASONS is
// enriched with UI label + icon (keys still come from the canonical list).

// ForLok Shared Constants - Canonical Source of Truth
// CommonJS export so the Node backend can require() this directly.
// The Expo app's Metro-local ESM copy at mobile-app/src/shared/constants.js is
// AUTO-GENERATED from this file — never hand-edit it. Regenerate with:
//   node scripts/sync-shared-constants.js      (from repo root)
// and run `... --check` in CI to fail on drift (AGENTS.md §4). The generated
// mobile copy enriches FLAG_REASONS with UI labels/icons; the canonical key
// list lives here.

export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  CITY_ADMIN: 'city_admin',
  DISTRICT_ADMIN: 'district_admin', // UI label "Zone Admin"
  WARD_ADMIN: 'ward_admin',
  CONTRACTOR: 'contractor',
  CIVILIAN: 'civilian',
};

// Escalation ordering (higher outranks lower; a suspended/deleted admin bubbles
// one tier up). Used by scopeFilter + escalation rules, never trusted from the
// client.
export const ROLE_RANK = {
  super_admin: 6,
  city_admin: 5,
  district_admin: 4,
  ward_admin: 3,
  contractor: 2,
  civilian: 1,
};

// Server-side escalation defaults (source of truth). Overridable at runtime via
// the `escalation.defaults` Setting document — the cron reads Setting first and
// falls back to these constants. SLA timestamps are stored in UTC and displayed
// in IST (Asia/Kolkata) by clients.
export const ESCALATION = {
  // A citizen reopens an issue >= this many times -> escalate to city_admin.
  ZONE_REOPEN_THRESHOLD: 2,
  // A zone-level SLA breach that stays unresolved past its deadline + this grace
  // period -> escalate to super_admin.
  CITY_BREACH_GRACE_HOURS: 24,
  // No admin action (status change / worker assignment) on an escalated issue
  // for this many hours -> escalate to super_admin.
  CITY_INACTION_HOURS: 24,
  // A critical issue (priorityScore >= CRITICAL_PRIORITY) unresolved this long
  // -> escalate directly to super_admin.
  CRITICAL_UNRESOLVED_HOURS: 12,
  // Issues with priorityScore >= this are "critical" for escalation purposes.
  CRITICAL_PRIORITY: 4.5,
  // Clients render SLA timestamps in Indian Standard Time regardless of where
  // the backend runs (backend always stores/compares UTC).
  DISPLAY_TZ: 'Asia/Kolkata',
};

// Socket.io event catalog shared by the backend (emitter) and both clients
// (portal + mobile listeners). Values are the wire event names — change a value
// only if the consumers are updated in the same change. The backend never emits
// to the broadcast namespace: events target room(s) via utils/socketRooms.js.
export const SOCKET_EVENTS = {
  ISSUE_CREATED: 'new_issue',
  ISSUE_UPDATED: 'issue_status_updated',
  ISSUE_UPVOTED: 'issue_upvoted',
  ISSUE_ESCALATED: 'issue_escalated',
  SLA_BREACHED: 'sla_breached',
  NOTIFICATION: 'notification',
  AUTH_OK: 'socket:authenticated',
  AUTH_FAILED: 'socket:auth_failed',
};

// Server-side routing outcome for an issue's tier assignment, set at creation
// time (see issueController.createIssue -> routeIssueToTier).
export const ROUTING_STATUS = {
  ROUTED: 'routed', // matched a seeded zone boundary -> district_admin of that zone
  GEOLOCATED: 'geolocated', // state+city resolved but no zone boundary matched
  NEAREST: 'nearest', // fell back to the nearest zone center
  UNROUTED: 'unrouted', // nothing resolvable (offline lookup, unknown pincode)
};

// Administrative scopes from narrowest to widest (scopeFilter keys).
export const SCOPE_LEVELS = ['ward', 'zone', 'city', 'state'];

// Structural escalation destinations on an Issue (escalatedTo field).
export const ESCALATION_TARGETS = {
  NONE: null,
  CITY_ADMIN: 'city_admin',
  SUPER_ADMIN: 'super_admin',
};

// Canonical admin areas / citizen location choices. The platform targets the
// Government of Jharkhand, so the district list covers Jharkhand; state covers
// all of India (a citizen can register from anywhere, the leaderboard groups
// by the district the USER chooses at signup — never derived from pincode).
export const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
  'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim',
  'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand',
  'West Bengal', 'Andaman & Nicobar Islands', 'Chandigarh',
  'Dadra & Nagar Haveli and Daman & Diu', 'Delhi', 'Jammu & Kashmir',
  'Ladakh', 'Lakshadweep', 'Puducherry',
];

export const JHARKHAND_DISTRICTS = [
  'Bokaro', 'Chatra', 'Deoghar', 'Dhanbad', 'Dumka', 'East Singhbhum',
  'Garhwa', 'Giridih', 'Godda', 'Gumla', 'Hazaribagh', 'Jamtara', 'Khunti',
  'Koderma', 'Latehar', 'Lohardaga', 'Pakur', 'Palamu', 'Ramgarh',
  'Ranchi', 'Sahibganj', 'Seraikela-Kharsawan', 'Simdega', 'West Singhbhum',
];

export const STATUS_LIFECYCLE = [
  'Reported',
  'Acknowledged',
  'Assigned',
  'In Progress',
  'Resolved',
  'Verified/Closed',
];

// Allowed administrator-driven status transitions: the valid target statuses for
// each current status. This is the single source of truth shared by the backend
// validator (backend-api/controllers/issueController.js) and the admin panel's
// "next valid action" controls (IssueDetailPage / IssueDetailPanel), so the UI
// can never offer a transition the API would reject.
//
//   Reported        -> Acknowledged                  (admin reviews the complaint)
//   Acknowledged    -> Assigned | In Progress        (assign a contractor, or act directly)
//   Assigned        -> In Progress                   (the assigned worker starts)
//   In Progress     -> Resolved                      (resolution report + after photo)
//   Resolved        -> Verified/Closed | In Progress (Zone Admin verifies, or sends to rework)
//   Verified/Closed -> In Progress                   (reopen a wrong closure for rework)
//   Flagged         -> Acknowledged | Assigned       (moderation cleared by an admin action)
//
// 'Flagged' is a moderation state, not a lifecycle step, so it only ever appears
// as a source. Citizens verify/reopen through their own narrower map
// (CITIZEN_TRANSITIONS in backend-api/controllers/issueController.js).
export const STATUS_TRANSITIONS = {
  Reported: ['Acknowledged'],
  Acknowledged: ['Assigned', 'In Progress'],
  Assigned: ['In Progress'],
  'In Progress': ['Resolved'],
  Resolved: ['Verified/Closed', 'In Progress'],
  'Verified/Closed': ['In Progress'],
  Flagged: ['Acknowledged', 'Assigned'],
};

// Statuses that mean "work is under way" and therefore require somebody
// accountable for it: either an assigned contractor, or the government official
// acting as the field authority (Issue.officerInCharge).
export const WORK_OWNER_STATUSES = ['Assigned', 'In Progress', 'Resolved'];

// Verifying and closing is the Zone Admin's accountability step: only
// district_admin ("Zone Admin") may move an issue to 'Verified/Closed'.
export const VERIFIER_ROLES = [ROLES.DISTRICT_ADMIN];

// Canonical moderation flag keys (backend enum + mobile labels derive from these)
export const FLAG_REASONS = [
  { key: 'spam_duplicate', label: 'Spam or duplicate', icon: 'delete' },
  { key: 'offensive', label: 'Offensive or inappropriate', icon: 'report' },
  { key: 'wrong_location', label: 'Wrong location or details', icon: 'location_off' },
  { key: 'fake_report', label: 'Fake or misleading report', icon: 'visibility_off' },
  { key: 'other', label: 'Other', icon: 'more_vert' },
];

// Server-enforced media upload limits (backend validates; app displays hints)
export const MEDIA_LIMITS = {
  MAX_IMAGE_MB: 5,
  MAX_VIDEO_MB: 50,
  MAX_FILES: 6,
};

// Server-awarded citizen points (authoritative — see backend-api/controllers/issueController.js)
export const POINTS = {
  REPORT: 25,
  UPVOTE: 5,
  VERIFY: 10,
};

export const STATUS_COLORS = {
  Reported: { bg: '#FEF3C7', text: '#92400E', badge: 'Warning' },
  Acknowledged: { bg: '#E0F2FE', text: '#075985', badge: 'Info' },
  Assigned: { bg: '#E0E7FF', text: '#3730A3', badge: 'Info' },
  'In Progress': { bg: '#FDE68A', text: '#78350F', badge: 'Warning' },
  Resolved: { bg: '#DCFCE7', text: '#166534', badge: 'Success' },
  'Verified/Closed': { bg: '#8BFE32', text: '#012D1D', badge: 'Verified' },
  // Moderation status set by POST /:id/flag (not a lifecycle step — admin
  // clears it by assigning a worker or PATCHing to a lifecycle status).
  Flagged: { bg: '#FEE2E2', text: '#991B1B', badge: 'Flagged' },
};

export const CATEGORIES = [
  {
    id: 'roads_infra',
    name: 'Roads & Infrastructure',
    examples: 'Potholes, broken footpaths, damaged roads',
    department: 'PWD / Roads',
    baseSeverity: 'Medium-High',
    severityScore: 3.5,
    slaHours: 48,
    icon: 'Construction',
  },
  {
    id: 'sanitation_waste',
    name: 'Sanitation & Waste',
    examples: 'Overflowing bins, illegal dumping, garbage piles',
    department: 'Sanitation',
    baseSeverity: 'Medium',
    severityScore: 3.0,
    slaHours: 24,
    icon: 'Trash2',
  },
  {
    id: 'water_supply',
    name: 'Water Supply',
    examples: 'No supply, water contamination, pipe leakage',
    department: 'Water Board',
    baseSeverity: 'High',
    severityScore: 4.0,
    slaHours: 12,
    icon: 'Droplets',
  },
  {
    id: 'drainage_sewage',
    name: 'Drainage & Sewage',
    examples: 'Open drains, sewage overflow, waterlogging',
    department: 'Sewage Dept',
    baseSeverity: 'High',
    severityScore: 4.0,
    slaHours: 24,
    icon: 'Waves',
  },
  {
    id: 'electricity_lights',
    name: 'Electricity & Streetlights',
    examples: 'Broken streetlights, exposed wiring, transformer issue',
    department: 'Electricity Board',
    baseSeverity: 'High',
    severityScore: 4.2,
    slaHours: 12,
    icon: 'Zap',
  },
  {
    id: 'safety_hazards',
    name: 'Public Safety Hazards',
    examples: 'Open manholes, fallen trees, structural damage',
    department: 'Disaster Mgmt / PWD',
    baseSeverity: 'Critical',
    severityScore: 5.0,
    slaHours: 6,
    icon: 'AlertTriangle',
  },
  {
    id: 'traffic_parking',
    name: 'Traffic & Parking',
    examples: 'Broken signals, illegal parking, missing signboards',
    department: 'Traffic Police',
    baseSeverity: 'Medium',
    severityScore: 3.0,
    slaHours: 24,
    icon: 'Car',
  },
  {
    id: 'public_health',
    name: 'Public Health & Pests',
    examples: 'Stagnant water breeding mosquitoes, stray animal hazard',
    department: 'Health Dept',
    baseSeverity: 'High',
    severityScore: 4.0,
    slaHours: 24,
    icon: 'HeartPulse',
  },
  {
    id: 'parks_green',
    name: 'Parks & Green Cover',
    examples: 'Damaged park equipment, illegal tree felling',
    department: 'Horticulture',
    baseSeverity: 'Low-Medium',
    severityScore: 2.5,
    slaHours: 72,
    icon: 'Trees',
  },
  {
    id: 'pollution',
    name: 'Pollution',
    examples: 'Air pollution, industrial noise, illegal waste burning',
    department: 'Pollution Control Board',
    baseSeverity: 'Medium-High',
    severityScore: 3.8,
    slaHours: 48,
    icon: 'CloudRain',
  },
  {
    id: 'encroachment',
    name: 'Encroachment / Illegal Construction',
    examples: 'Footpath encroachment, illegal structures',
    department: 'Municipal Enforcement',
    baseSeverity: 'Medium',
    severityScore: 3.0,
    slaHours: 48,
    icon: 'Building2',
  },
  {
    id: 'public_amenities',
    name: 'Public Amenities',
    examples: 'Broken public toilets, dysfunctional handpumps',
    department: 'Municipal Amenities',
    baseSeverity: 'Medium',
    severityScore: 3.0,
    slaHours: 48,
    icon: 'Bath',
  },
  {
    id: 'vandalism',
    name: 'Vandalism',
    examples: 'Graffiti, public property damage',
    department: 'Municipal Enforcement',
    baseSeverity: 'Low',
    severityScore: 2.0,
    slaHours: 72,
    icon: 'ShieldAlert',
  },
];

// Priority score calculation formula per Section 8 of AGENTS.md
export function calculatePriorityScore({
  categorySeverity = 3.0,
  upvotes = 1,
  duplicateReports = 1,
  proximitySensitiveSite = false,
  hoursOpen = 0,
  isSafetyHazard = false,
}) {
  if (isSafetyHazard) return 5.0; // Safety flag forces Critical (5.0)

  let score = categorySeverity;

  // Upvotes & Duplicate weight
  const communityWeight = Math.min((upvotes + duplicateReports * 2) * 0.2, 1.5);
  score += communityWeight;

  // Proximity to sensitive site (school, hospital, main road)
  if (proximitySensitiveSite) score += 0.5;

  // Time open escalation (0.1 per 12 hours)
  score += Math.min((hoursOpen / 12) * 0.1, 1.0);

  return Math.min(Math.round(score * 10) / 10, 5.0);
}

