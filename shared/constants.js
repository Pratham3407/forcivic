// ForLok Shared Constants - Canonical Source of Truth

export const ROLES = {
  CIVILIAN: 'civilian',
  DISTRICT_ADMIN: 'district_admin',
  CITY_ADMIN: 'city_admin',
};

export const STATUS_LIFECYCLE = [
  'Reported',
  'Acknowledged',
  'Assigned',
  'In Progress',
  'Resolved',
  'Verified/Closed',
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
