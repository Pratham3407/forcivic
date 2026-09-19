require('dotenv').config({ path: __dirname + '/../.env' });
const mongoose = require('mongoose');
const Admin = require('../models/Admin');
const Worker = require('../models/Worker');
const bcrypt = require('bcryptjs');

const MONGODB_URI = process.env.MONGODB_URI;

const departments = [
  'Sanitation',
  'Roads & Maintenance',
  'Water Supply',
  'Electrical',
  'Public Health'
];

async function seed() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to DB');

    // Clean up old seeded workers
    await Worker.deleteMany({ name: { $regex: 'Worker' } });
    console.log('Cleared old test workers');

    // Get the 5 Vadodara Zone Admins
    const zoneAdmins = await Admin.find({ email: { $regex: 'vadodara' }, role: 'district_admin' });

    if (zoneAdmins.length !== 5) {
      console.log(`Found ${zoneAdmins.length} zone admins instead of 5. Please run seed-vadodara-zones.js first.`);
      process.exit(1);
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash('worker123', salt);

    for (let i = 0; i < zoneAdmins.length; i++) {
      const admin = zoneAdmins[i];
      const dept = departments[i];
      
      const workerId = `WRK-2026-${1000 + i}`;
      
      await Worker.create({
        workerId,
        name: `${admin.name.split(' ')[0]} Worker`,
        contact: `987654321${i}`,
        department: dept,
        password: passwordHash,
        status: 'active',
        address: `${dept} Depot, ${admin.name} Jurisdiction, Vadodara`,
        aadharNumber: `1234 5678 901${i}`,
        zoneAdminId: admin._id, // Assign to this specific zone minister
      });
      console.log(`Created Worker for ${admin.name} in department ${dept}`);
    }

    console.log('Successfully seeded 5 workers across 5 zones!');
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

seed();
