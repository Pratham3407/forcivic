const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');
const Admin = require('../models/Admin');
const Worker = require('../models/Worker');
const bcrypt = require('bcryptjs');

// Default IDs
const SUPER_ADMIN_ID = 'CITY-ADMIN-01';
const TALUKA_ADMIN_ID = 'AREA-ADMIN-01';
const WORKER_ID = 'WORKER-01';
const DEFAULT_PASSWORD = 'password123';

const seed = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/forcivic', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('Connected to DB');

    // 1. Create Super Admin
    const superAdmin = await Admin.findOne({ adminId: SUPER_ADMIN_ID });
    if (!superAdmin) {
      await Admin.create({
        adminId: SUPER_ADMIN_ID,
        name: 'Super Admin',
        email: 'superadmin@city.gov',
        password: DEFAULT_PASSWORD,
        role: 'city_admin',
        assignedArea: 'All',
        department: 'City Corporation'
      });
      console.log(`Created Super Admin: ${SUPER_ADMIN_ID}`);
    } else {
      console.log(`Super Admin ${SUPER_ADMIN_ID} already exists.`);
    }

    // 2. Create Area Admin
    const areaAdmin = await Admin.findOne({ adminId: TALUKA_ADMIN_ID });
    if (!areaAdmin) {
      await Admin.create({
        adminId: TALUKA_ADMIN_ID,
        name: 'Market Char Rasta Admin',
        email: 'marketadmin@city.gov',
        password: DEFAULT_PASSWORD,
        role: 'district_admin',
        assignedArea: 'Market Char Rasta',
        department: 'PWD'
      });
      console.log(`Created Area Admin: ${TALUKA_ADMIN_ID}`);
    } else {
      console.log(`Area Admin ${TALUKA_ADMIN_ID} already exists.`);
    }

    // 3. Create Worker
    const worker = await Worker.findOne({ workerId: WORKER_ID });
    if (!worker) {
      await Worker.create({
        workerId: WORKER_ID,
        name: 'John Doe (Field Worker)',
        password: DEFAULT_PASSWORD,
        contact: '9876543210',
        department: 'PWD',
        status: 'active'
      });
      console.log(`Created Worker: ${WORKER_ID}`);
    } else {
      console.log(`Worker ${WORKER_ID} already exists.`);
    }

    process.exit(0);
  } catch (error) {
    console.error('Error seeding data:', error);
    process.exit(1);
  }
};

seed();
