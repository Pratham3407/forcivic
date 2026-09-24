// ForLok Shared Constants - Canonical Source of Truth
// Metro-local ESM copy of /shared/constants.js (see AGENTS.md §4 — keep in sync).
// FLAG_REASONS here is enriched with UI labels/icons; the canonical key list
// lives in the root /shared copy (backend validates against it).

export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  CITY_ADMIN: 'city_admin',
  DISTRICT_ADMIN: 'district_admin', // UI label "Zone Admin"
  WORKER: 'worker',
  CIVILIAN: 'civilian',
};

// Escalation ordering + server-side escalation defaults (mirror of /shared).
export const ROLE_RANK = {
  super_admin: 5,
  city_admin: 4,
  district_admin: 3,
  worker: 2,
  civilian: 1,
};

export const ESCALATION = {
  ZONE_REOPEN_THRESHOLD: 2,
  CITY_BREACH_GRACE_HOURS: 24,
  CITY_INACTION_HOURS: 24,
  CRITICAL_UNRESOLVED_HOURS: 12,
  CRITICAL_PRIORITY: 4.5,
  DISPLAY_TZ: 'Asia/Kolkata',
};

export const ROUTING_STATUS = {
  ROUTED: 'routed',
  GEOLOCATED: 'geolocated',
  NEAREST: 'nearest',
  UNROUTED: 'unrouted',
};

export const SCOPE_LEVELS = ['zone', 'city', 'state'];

export const ESCALATION_TARGETS = {
  NONE: null,
  CITY_ADMIN: 'city_admin',
  SUPER_ADMIN: 'super_admin',
};

// Canonical location choices — the citizen PICKS these at signup (never derived
// from pincode). Mirrors /shared/constants.js (AGENTS.md §4 — keep in sync).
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

// Server-awarded citizen points (authoritative — see backend-api/controllers/issueController.js)
export const POINTS = {
  REPORT: 25,
  UPVOTE: 5,
  VERIFY: 10,
};

// Server-enforced media upload limits (app displays hints; backend enforces)
export const MEDIA_LIMITS = {
  MAX_IMAGE_MB: 5,
  MAX_VIDEO_MB: 50,
  MAX_FILES: 6,
};

// Moderation flag reasons for the flag-an-issue flow. Keep in sync with
// FLAG_REASONS in backend-api/controllers/flagController.js — the backend
// rejects unknown reason keys with a 400.
export const FLAG_REASONS = [
  { key: 'spam_duplicate', label: 'Spam or duplicate', icon: 'delete' },
  { key: 'offensive', label: 'Offensive or inappropriate', icon: 'report' },
  { key: 'wrong_location', label: 'Wrong location or details', icon: 'location_off' },
  { key: 'fake_report', label: 'Fake or misleading report', icon: 'visibility_off' },
  { key: 'other', label: 'Other', icon: 'more_vert' },
];

export const STATUS_COLORS = {
  Reported: { bg: '#FEF3C7', text: '#92400E', badge: 'Warning' },
  Acknowledged: { bg: '#E0F2FE', text: '#075985', badge: 'Info' },
  Assigned: { bg: '#E0E7FF', text: '#3730A3', badge: 'Info' },
  'In Progress': { bg: '#FDE68A', text: '#78350F', badge: 'Warning' },
  Resolved: { bg: '#DCFCE7', text: '#166534', badge: 'Success' },
  'Verified/Closed': { bg: '#8BFE32', text: '#012D1D', badge: 'Verified' },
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
