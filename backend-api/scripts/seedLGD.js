const mongoose = require('mongoose');
const City = require('../models/City');
require('dotenv').config({ path: '../.env' }); // Make sure to load env vars if needed

// Simulating the official Local Government Directory (LGD) dataset
// In a real scenario, this would be parsing a massive GeoJSON/Shapefile downloaded from data.gov.in
const LGD_DATASET = [
  {
    name: 'Anand',
    stateCode: 'GJ',
    district: 'Anand',
    lgdCode: 'LGD-252194',
    center: [72.9289, 22.5645], // [lon, lat]
    boundary: {
      type: 'Polygon',
      coordinates: [[
        [72.9000, 22.5400],
        [72.9600, 22.5400],
        [72.9600, 22.5800],
        [72.9000, 22.5800],
        [72.9000, 22.5400]
      ]]
    }
  },
  {
    name: 'Vadodara',
    stateCode: 'GJ',
    district: 'Vadodara',
    lgdCode: 'LGD-252195',
    center: [73.1812, 22.3072],
    boundary: {
      type: 'Polygon',
      coordinates: [[
        [73.1000, 22.2500],
        [73.2500, 22.2500],
        [73.2500, 22.3500],
        [73.1000, 22.3500],
        [73.1000, 22.2500]
      ]]
    }
  }
];

async function seedLGD() {
  try {
    // Connect to DB directly for the script
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(process.env.MONGO_URI || 'mongodb+srv://admin:admin@cluster0.27ytejw.mongodb.net/forcivic?retryWrites=true&w=majority');
      console.log('MongoDB Connected for LGD Seed');
    }

    console.log(`Starting LGD Database ingestion for ${LGD_DATASET.length} cities...`);

    let added = 0;
    let updated = 0;

    for (const cityData of LGD_DATASET) {
      // Upsert: Match by lgdCode or (stateCode + name)
      const existing = await City.findOne({ 
        $or: [ { lgdCode: cityData.lgdCode }, { stateCode: cityData.stateCode, name: cityData.name } ] 
      });

      if (existing) {
        existing.boundary = cityData.boundary;
        existing.center = cityData.center;
        existing.lgdCode = cityData.lgdCode;
        await existing.save();
        updated++;
        console.log(`[LGD SYNC] Updated existing city: ${cityData.name}, ${cityData.stateCode}`);
      } else {
        await City.create(cityData);
        added++;
        console.log(`[LGD SYNC] Created new city from LGD: ${cityData.name}, ${cityData.stateCode}`);
      }
    }

    console.log(`\nLGD Seeding Complete!`);
    console.log(`Newly Added: ${added}`);
    console.log(`Updated Boundaries: ${updated}`);

    process.exit(0);
  } catch (err) {
    console.error('LGD Seeding Failed:', err);
    process.exit(1);
  }
}

seedLGD();
