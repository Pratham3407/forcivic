// Mock Civic Issues Seed Data (Jharkhand Cities)

export const MOCK_ISSUES = [
  {
    id: 'TKT-2026-834001-094',
    category: 'Roads & Infrastructure',
    categoryId: 'roads_infra',
    title: 'Severe Pothole & Caved Asphalt near Main Road Crossing',
    description: 'Deep caved-in pothole near Albert Ekka Chowk causing severe traffic slowdowns and two-wheeler accidents during monsoon rains.',
    locationName: 'Albert Ekka Chowk, Main Road, Ranchi',
    pincode: '834001',
    coordinates: { latitude: 23.3700, longitude: 85.3250 },
    photoUrl: 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80',
    status: 'In Progress',
    priorityScore: 4.6,
    isSafetyHazard: true,
    reportedBy: { name: 'Rahul Sharma', points: 140, pincode: '834001' },
    upvotes: 42,
    duplicateReports: 3,
    department: 'PWD / Roads',
    assignedWorker: { name: 'Vikram Singh (Junior Engineer, PWD)', contact: '+91 94311 00291' },
    officerInCharge: { name: 'Er. A. K. Verma (District Executive Engineer)', contact: '+91 94311 00100' },
    slaHoursTotal: 48,
    slaHoursRemaining: 14,
    reportedAt: '2026-08-05 09:30 AM',
    timeline: [
      { status: 'Reported', time: 'Aug 5, 09:30 AM', note: 'Issue reported by Rahul Sharma + 3 nearby citizens.' },
      { status: 'Acknowledged', time: 'Aug 5, 11:15 AM', note: 'Acknowledged by Ranchi District Admin Portal.' },
      { status: 'Assigned', time: 'Aug 5, 02:00 PM', note: 'Assigned to PWD Ward 12 Road Repair Team.' },
      { status: 'In Progress', time: 'Aug 6, 08:30 AM', note: 'Work crew deployed. Cold-mix asphalt patch filling in progress.' }
    ]
  },
  {
    id: 'TKT-2026-834001-112',
    category: 'Public Safety Hazards',
    categoryId: 'safety_hazards',
    title: 'Exposed High-Voltage Cable & Open Junction Box',
    description: 'Electric transformer box door is broken and high voltage wires are hanging low near a public school entrance. Immediate hazard to children.',
    locationName: 'Near Zilla School, Circular Road, Ranchi',
    pincode: '834001',
    coordinates: { latitude: 23.3750, longitude: 85.3310 },
    photoUrl: 'https://images.unsplash.com/photo-1544725176-7c40e5a71c5e?auto=format&fit=crop&w=800&q=80',
    status: 'Assigned',
    priorityScore: 5.0,
    isSafetyHazard: true,
    reportedBy: { name: 'Priya Mahato', points: 210, pincode: '834001' },
    upvotes: 89,
    duplicateReports: 7,
    department: 'Electricity Board (JBVNL)',
    assignedWorker: { name: 'Sanjay Hembrom (Line Inspector)', contact: '+91 94311 55410' },
    officerInCharge: { name: 'Er. S. N. Roy (Assistant Electrical Engineer)', contact: '+91 94311 55001' },
    slaHoursTotal: 6,
    slaHoursRemaining: 2,
    reportedAt: '2026-08-06 01:15 PM',
    timeline: [
      { status: 'Reported', time: 'Aug 6, 01:15 PM', note: 'Critical Safety Hazard flagged. Priority set to 5.0.' },
      { status: 'Acknowledged', time: 'Aug 6, 01:22 PM', note: 'Auto-acknowledged due to Critical Safety override.' },
      { status: 'Assigned', time: 'Aug 6, 01:45 PM', note: 'Assigned to JBVNL Emergency Line Response Unit.' }
    ]
  },
  {
    id: 'TKT-2026-831001-045',
    category: 'Sanitation & Waste',
    categoryId: 'sanitation_waste',
    title: 'Overflowing Garbage Bin & Illegal Waste Dump',
    description: 'Municipal garbage dump bin has overflowed onto the road. Bad odor and health hazard for residents of Sakchi Market area.',
    locationName: 'Sakchi Market, Jamshedpur',
    pincode: '831001',
    coordinates: { latitude: 22.8046, longitude: 86.2029 },
    photoUrl: 'https://images.unsplash.com/photo-1530587191325-3db32d826c18?auto=format&fit=crop&w=800&q=80',
    status: 'Resolved',
    priorityScore: 3.4,
    isSafetyHazard: false,
    reportedBy: { name: 'Amit Kumar', points: 95, pincode: '831001' },
    upvotes: 24,
    duplicateReports: 1,
    department: 'Sanitation (JNACO)',
    assignedWorker: { name: 'Rameshwar Oraon (Sanitation Supervisor)', contact: '+91 94313 11200' },
    officerInCharge: { name: 'M. K. Singh (Sanitation Officer)', contact: '+91 94313 11000' },
    slaHoursTotal: 24,
    slaHoursRemaining: 0,
    reportedAt: '2026-08-04 10:00 AM',
    resolutionPhotoUrl: 'https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&w=800&q=80',
    timeline: [
      { status: 'Reported', time: 'Aug 4, 10:00 AM', note: 'Reported by Amit Kumar.' },
      { status: 'Acknowledged', time: 'Aug 4, 11:30 AM', note: 'Acknowledged by Jamshedpur Municipal Corp.' },
      { status: 'Assigned', time: 'Aug 4, 01:00 PM', note: 'Assigned to Sakchi Sector Sanitation Crew.' },
      { status: 'In Progress', time: 'Aug 4, 04:00 PM', note: 'Compactor vehicle deployed.' },
      { status: 'Resolved', time: 'Aug 5, 09:00 AM', note: 'Garbage cleared, bin disinfected. Photo proof uploaded by Rameshwar Oraon.' },
      { status: 'Verified/Closed', time: 'Aug 5, 02:00 PM', note: 'Verified by citizen upvoters.' }
    ]
  },
  {
    id: 'TKT-2026-826001-088',
    category: 'Water Supply',
    categoryId: 'water_supply',
    title: 'Burst Main Pipeline Causing Severe Water Leakage',
    description: 'Clean drinking water drinking pipeline burst on Katras Road. Thousands of liters of water wasting while water supply to Colony is cut.',
    locationName: 'Katras Road, Bank More, Dhanbad',
    pincode: '826001',
    coordinates: { latitude: 23.7957, longitude: 86.4304 },
    photoUrl: 'https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?auto=format&fit=crop&w=800&q=80',
    status: 'Reported',
    priorityScore: 4.1,
    isSafetyHazard: false,
    reportedBy: { name: 'Sunita Devi', points: 310, pincode: '826001' },
    upvotes: 62,
    duplicateReports: 4,
    department: 'Water Board (DWSD Dhanbad)',
    assignedWorker: null,
    officerInCharge: { name: 'Er. B. P. Soren (Executive Engineer DWSD)', contact: '+91 94317 22100' },
    slaHoursTotal: 12,
    slaHoursRemaining: 8,
    reportedAt: '2026-08-06 04:00 PM',
    timeline: [
      { status: 'Reported', time: 'Aug 6, 04:00 PM', note: 'Reported by Sunita Devi + 4 duplicates merged into thread.' }
    ]
  }
];

export const MOCK_USER = {
  name: 'Ananya Roy',
  contact: '+91 98351 90214',
  role: 'civilian',
  pincode: '834001',
  district: 'Ranchi',
  state: 'Jharkhand',
  points: 240,
  verifiedReports: 8,
  rank: 4,
  badges: [
    { title: 'Pothole Sentinel', icon: 'Shield', date: 'Jul 2026' },
    { title: 'Civic Guardian', icon: 'Award', date: 'Aug 2026' },
    { title: 'Verified Spotter', icon: 'CheckCircle', date: 'Aug 2026' }
  ]
};

export const MOCK_LEADERBOARD = [
  { rank: 1, name: 'Sanjay Prasad', points: 580, verified: 19, district: 'Ranchi' },
  { rank: 2, name: 'Priya Mahato', points: 430, verified: 14, district: 'Ranchi' },
  { rank: 3, name: 'Sunita Devi', points: 310, verified: 11, district: 'Dhanbad' },
  { rank: 4, name: 'Ananya Roy (You)', points: 240, verified: 8, district: 'Ranchi', isUser: true },
  { rank: 5, name: 'Rahul Sharma', points: 210, verified: 7, district: 'Ranchi' },
  { rank: 6, name: 'Amit Kumar', points: 180, verified: 6, district: 'Jamshedpur' }
];
