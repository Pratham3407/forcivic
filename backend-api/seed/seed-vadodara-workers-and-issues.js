require('dotenv').config({ path: __dirname + '/../.env' });
const mongoose = require('mongoose');
const Admin = require('../models/Admin');
const Worker = require('../models/Worker');
const Issue = require('../models/Issue');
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

    // Clean up old seeded test issues created by this script
    await Issue.deleteMany({ 'reportedBy.name': 'System Seed' });

    // Get the Central Zone Admin (Zone 5)
    const centralZoneAdmins = await Admin.find({ email: { $regex: 'vadodara' }, role: 'district_admin' });
    if (centralZoneAdmins.length < 5) {
      console.log(`Found ${centralZoneAdmins.length} zone admins. Please run seed-vadodara-zones.js first.`);
      process.exit(1);
    }
    
    // Zone 5 is the 5th admin in our array from the original script
    const admin = centralZoneAdmins[4]; 

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash('worker123', salt);

    for (let i = 0; i < 5; i++) {
      const dept = departments[i];
      
      const workerId = `WRK-2026-${1000 + i}`;
      
      // Create Worker
      const worker = await Worker.create({
        workerId,
        name: `Central Zone Worker ${i+1}`,
        contact: `987654321${i}`,
        department: dept,
        password: passwordHash,
        status: 'active',
        address: `${dept} Depot, Central Zone, Vadodara`,
        aadharNumber: `1234 5678 901${i}`,
        zoneAdminId: admin._id,
      });
      console.log(`Created Worker in Zone 5 for department ${dept}`);

      // Create an Issue assigned to this worker
      const ticketId = `TKT-${Math.floor(100000 + Math.random() * 900000)}`;
      await Issue.create({
        ticketId,
        category: dept,
        categoryId: `CAT-${i}`,
        title: `${dept} Issue in Central Zone`,
        description: `This is a test issue for the ${dept} department in Central Zone.`,
        locationName: 'Central Zone Main Road',
        pincode: '390001',
        location: {
          type: 'Point',
          coordinates: [73.18, 22.31] // Approximate Central Zone coordinates
        },
        status: 'Assigned',
        department: dept,
        reportedBy: {
          name: 'System Seed',
          contact: '9999999999',
          pincode: '390001'
        },
        assignedWorker: {
          name: worker.name,
          contact: worker.contact,
          workerId: worker._id
        },
        officerInCharge: {
          name: admin.name,
          contact: admin.phone || '8888888888'
        },
        timeline: [
          { status: 'Reported', time: new Date().toISOString(), note: 'Issue logged.' },
          { status: 'Assigned', time: new Date().toISOString(), note: `Assigned to ${worker.name}.` }
        ]
      });
      console.log(`Created and assigned Issue ${ticketId} to worker ${worker.name}`);
    }

    console.log('Successfully seeded workers and issues for Zone 5!');
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

seed();
