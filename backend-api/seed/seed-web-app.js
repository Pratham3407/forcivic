const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Admin = require('../models/Admin');
const City = require('../models/City');
const Zone = require('../models/Zone');

// Dummy boundaries (Rectangles roughly matching the areas)
const ahmedabadBoundary = {
  type: 'Polygon',
  coordinates: [[[72.5, 22.9], [72.7, 22.9], [72.7, 23.1], [72.5, 23.1], [72.5, 22.9]]]
};

const vadodaraBoundary = {
  type: 'Polygon',
  coordinates: [[[73.1, 22.2], [73.3, 22.2], [73.3, 22.4], [73.1, 22.4], [73.1, 22.2]]]
};

const createZonePolygon = (baseLng, baseLat, offset) => ({
  type: 'Polygon',
  coordinates: [[
    [baseLng + offset, baseLat + offset],
    [baseLng + offset + 0.05, baseLat + offset],
    [baseLng + offset + 0.05, baseLat + offset + 0.05],
    [baseLng + offset, baseLat + offset + 0.05],
    [baseLng + offset, baseLat + offset]
  ]]
});

const seedWebApp = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/forcivic', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('Connected to DB');

    // 1. Clear existing web-app related collections
    console.log('Clearing existing Admins, Cities, and Zones...');
    await Admin.deleteMany({});
    await City.deleteMany({});
    await Zone.deleteMany({});

    // 2. Create Super Admin
    const superAdmin = await Admin.create({
      adminId: 'SUP-001',
      name: 'Super Admin',
      email: 'superadmin@forcivic.gov.in',
      password: 'password123',
      role: 'super_admin',
      stateCode: 'GJ',
      department: 'State Administration'
    });
    console.log('Created Super Admin: superadmin@forcivic.gov.in / password123');

    // 3. Create Cities
    const ahmedabad = await City.create({
      name: 'Ahmedabad',
      stateCode: 'GJ',
      boundary: ahmedabadBoundary
    });
    const vadodara = await City.create({
      name: 'Vadodara',
      stateCode: 'GJ',
      boundary: vadodaraBoundary
    });
    console.log('Created Cities: Ahmedabad, Vadodara');

    // 4. Create City Admins
    const ahmedabadAdmin = await Admin.create({
      adminId: 'CITY-AHM-01',
      name: 'Ahmedabad City Admin',
      email: 'ahmedabad@forcivic.gov.in',
      password: 'password123',
      role: 'city_admin',
      stateCode: 'GJ',
      cityId: ahmedabad._id,
      assignedArea: JSON.stringify(ahmedabadBoundary),
      department: 'Ahmedabad Municipal Corporation'
    });
    const vadodaraAdmin = await Admin.create({
      adminId: 'CITY-VAD-01',
      name: 'Vadodara City Admin',
      email: 'vadodara@forcivic.gov.in',
      password: 'password123',
      role: 'city_admin',
      stateCode: 'GJ',
      cityId: vadodara._id,
      assignedArea: JSON.stringify(vadodaraBoundary),
      department: 'Vadodara Municipal Corporation'
    });
    console.log('Created City Admins for Ahmedabad and Vadodara');

    // 5. Create Zones and Zone Admins for Ahmedabad
    for (let i = 1; i <= 5; i++) {
      const zoneBoundary = createZonePolygon(72.5, 22.9, i * 0.02);
      const zone = await Zone.create({
        name: `Ahmedabad Zone ${i}`,
        cityId: ahmedabad._id,
        stateCode: 'GJ',
        boundary: zoneBoundary,
        center: [72.5 + i * 0.02, 22.9 + i * 0.02]
      });

      await Admin.create({
        adminId: `ZONE-AHM-0${i}`,
        name: `Ahmedabad Zone ${i} Admin`,
        email: `ahm.zone${i}@forcivic.gov.in`,
        password: 'password123',
        role: 'district_admin',
        stateCode: 'GJ',
        cityId: ahmedabad._id,
        zoneId: zone._id,
        assignedArea: JSON.stringify(zoneBoundary),
        department: 'Zone Administration'
      });
    }

    // 6. Create Zones and Zone Admins for Vadodara
    for (let i = 1; i <= 5; i++) {
      const zoneBoundary = createZonePolygon(73.1, 22.2, i * 0.02);
      const zone = await Zone.create({
        name: `Vadodara Zone ${i}`,
        cityId: vadodara._id,
        stateCode: 'GJ',
        boundary: zoneBoundary,
        center: [73.1 + i * 0.02, 22.2 + i * 0.02]
      });

      await Admin.create({
        adminId: `ZONE-VAD-0${i}`,
        name: `Vadodara Zone ${i} Admin`,
        email: `vad.zone${i}@forcivic.gov.in`,
        password: 'password123',
        role: 'district_admin',
        stateCode: 'GJ',
        cityId: vadodara._id,
        zoneId: zone._id,
        assignedArea: JSON.stringify(zoneBoundary),
        department: 'Zone Administration'
      });
    }
    console.log('Created 5 Zones and Zone Admins for each city');

    console.log('Web-app seeding completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Error seeding web-app data:', error);
    process.exit(1);
  }
};

seedWebApp();
