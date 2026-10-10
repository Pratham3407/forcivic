const mongoose = require('mongoose');

async function clean() {
  await mongoose.connect('mongodb+srv://pratham3407_db_user:zIhUcDmw14Dc01lP@cluster0.27ytejw.mongodb.net');
  console.log('Connected to DB');

  // Delete all Zones and Wards
  await mongoose.connection.collection('zones').deleteMany({});
  console.log('Deleted all zones');
  await mongoose.connection.collection('wards').deleteMany({});
  console.log('Deleted all wards');

  // Delete all subordinate Admins (Zone Admins, Ward Admins, Contractors)
  await mongoose.connection.collection('admins').deleteMany({
    role: { $in: ['district_admin', 'ward_admin', 'contractor'] }
  });
  console.log('Deleted all subordinate admins (Zone, Ward, Contractor)');

  // Clear boundaries from Cities (forces re-upload/re-generation of city boundary)
  await mongoose.connection.collection('cities').updateMany(
    {},
    { $unset: { boundary: 1, center: 1 } }
  );
  console.log('Reset all City boundaries');

  // Delete all Issues
  await mongoose.connection.collection('issues').deleteMany({});
  console.log('Deleted all issues');

  console.log('Cleanup complete!');
  process.exit(0);
}

clean().catch(err => {
  console.error(err);
  process.exit(1);
});
