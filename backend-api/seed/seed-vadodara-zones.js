require('dotenv').config({ path: __dirname + '/../.env' });
const mongoose = require('mongoose');
const Admin = require('../models/Admin');
const bcrypt = require('bcryptjs');

const MONGODB_URI = process.env.MONGODB_URI;

const vadodaraZones = [
  {
    name: 'North Zone',
    bounds: { n: 22.38, s: 22.33, e: 73.22, w: 73.15 }
  },
  {
    name: 'South Zone',
    bounds: { n: 22.30, s: 22.25, e: 73.22, w: 73.15 }
  },
  {
    name: 'East Zone',
    bounds: { n: 22.33, s: 22.30, e: 73.25, w: 73.20 }
  },
  {
    name: 'West Zone',
    bounds: { n: 22.33, s: 22.30, e: 73.17, w: 73.12 }
  },
  {
    name: 'Central Zone',
    bounds: { n: 22.33, s: 22.30, e: 73.20, w: 73.17 }
  }
];

const generateGeoJSON = ({ n, s, e, w }) => {
  return JSON.stringify({
    type: 'Polygon',
    coordinates: [[
      [w, s],
      [e, s],
      [e, n],
      [w, n],
      [w, s]
    ]]
  });
};

async function seed() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to DB');

    // Clean up old ones for a fresh state
    await Admin.deleteMany({ email: { $regex: 'vadodara' } });

    for (let i = 0; i < vadodaraZones.length; i++) {
      const zone = vadodaraZones[i];
      const adminId = `VMC-ZONE-${i + 1}`;
      const email = `zone${i + 1}@vadodara.gov.in`;
      
      const admin = new Admin({
        adminId,
        name: `${zone.name} Officer`,
        email,
        password: 'password123',
        role: 'district_admin',
        assignedArea: generateGeoJSON(zone.bounds),
        department: 'Vadodara Municipal Corporation',
        phone: `+91 98765 0000${i}`,
      });

      await admin.save();
      console.log(`Created ${zone.name} Admin: ${email}`);
    }

    console.log('Seeding complete.');
    process.exit(0);
  } catch (error) {
    console.error('Seeding failed:', error);
    process.exit(1);
  }
}

seed();
