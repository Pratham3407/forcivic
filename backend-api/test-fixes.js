const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { updateIssueStatus } = require('../backend-api/controllers/issueController');
const Issue = require('../backend-api/models/Issue');
const User = require('../backend-api/models/User');

let mongoServer;

async function setupDb() {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
}

async function teardownDb() {
  await mongoose.disconnect();
  await mongoServer.stop();
}

function mockRes() {
  const res = {};
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data) => {
    res.data = data;
    return res;
  };
  return res;
}

// Distance util for setting up test coords
// Haversine inversely
function offsetCoordinate(lat, lon, distanceMeters) {
  const R = 6371e3;
  const latOffset = (distanceMeters / R) * (180 / Math.PI);
  return [lon, lat + latOffset];
}

async function runTests() {
  await setupDb();
  let passed = 0;
  let failed = 0;
  const assert = (condition, msg) => {
    if (condition) {
      console.log(`✅ ${msg}`);
      passed++;
    } else {
      console.error(`❌ ${msg}`);
      failed++;
    }
  };

  const assertAsync = async (conditionPromise, msg) => {
     try {
         const condition = await conditionPromise;
         assert(condition, msg);
     } catch (e) {
         assert(false, `${msg} (Error: ${e.message})`);
     }
  }

  const baseLocation = { type: 'Point', coordinates: [77.2090, 28.6139] }; // lon, lat
  
  // Create user
  const user = await User.create({ name: 'Citizen', phone: '1234567890', pinCode: '110001', pushToken: 'test' });
  const zoneId1 = new mongoose.Types.ObjectId();
  const zoneId2 = new mongoose.Types.ObjectId();
  const wardId = new mongoose.Types.ObjectId();
  const workerId = new mongoose.Types.ObjectId();

  // Create issues
  const issue1 = await Issue.create({
    ticketId: 'TKT-1', category: 'Water', categoryId: 'W1', title: 'Leak', description: 'Leak',
    locationName: 'Delhi', pincode: '110001', status: 'In Progress',
    location: baseLocation,
    zoneId: zoneId1,
    assignedWorker: { workerId }
  });

  const issue2 = await Issue.create({
    ticketId: 'TKT-2', category: 'Water', categoryId: 'W1', title: 'Leak', description: 'Leak',
    locationName: 'Delhi', pincode: '110001', status: 'In Progress',
    location: baseLocation,
    zoneId: zoneId1,
    wardId: wardId
  });

  const issue3 = await Issue.create({
    ticketId: 'TKT-3', category: 'Water', categoryId: 'W1', title: 'Leak', description: 'Leak',
    locationName: 'Delhi', pincode: '110001', status: 'Resolved',
    location: baseLocation,
    zoneId: zoneId1,
    reportedBy: { userId: user._id }
  });

  // TEST 1: Contractor Authorization
  // Try to Verify/Close as Contractor -> Should fail
  let req = { user: { id: workerId, role: 'contractor' }, params: { id: issue3._id }, body: { status: 'Verified/Closed' }, app: { get: () => null } };
  let res = mockRes();
  await updateIssueStatus(req, res);
  assert(res.statusCode === 403 && res.data.message.includes('Contractors and Ward Admins cannot verify'), 'Contractor cannot verify work');

  // Try to Resolve as Contractor assigned to issue -> Should succeed
  // Need coordinates inside 500m. 400m away.
  const coords400m = offsetCoordinate(baseLocation.coordinates[1], baseLocation.coordinates[0], 400);
  req = { 
    user: { id: workerId, role: 'contractor' }, 
    params: { id: issue1._id }, 
    body: { status: 'Resolved', resolutionReport: { afterPhotoUrl: 'url', location: { coordinates: coords400m } } }, 
    app: { get: () => null } 
  };
  res = mockRes();
  await updateIssueStatus(req, res);
  assert(res.statusCode === undefined, `Contractor can resolve assigned issue within geofence. Got: ${res.statusCode} ${res.data?.message}`); // no response means it finished ok? Wait, it returns undefined if successful. Actually wait, let's check issueController... it does NOT res.status(200).json(doc)! Oh, let's check `updateIssueStatus`!

  // TEST 2: Geofence limits
  // 501m away -> Should fail
  const coords501m = offsetCoordinate(baseLocation.coordinates[1], baseLocation.coordinates[0], 501);
  req = { 
    user: { id: workerId, role: 'contractor' }, 
    params: { id: issue1._id }, 
    body: { status: 'Resolved', resolutionReport: { afterPhotoUrl: 'url', location: { coordinates: coords501m } } }, 
    app: { get: () => null } 
  };
  res = mockRes();
  await updateIssueStatus(req, res);
  assert(res.statusCode === 400 && res.data.message.includes('500m'), 'Geofence strictly rejects 501m');

  // TEST 3: Ward Admin Authorization
  req = { user: { id: new mongoose.Types.ObjectId(), role: 'ward_admin', wardId: wardId }, params: { id: issue2._id }, body: { status: 'Resolved', resolutionReport: { afterPhotoUrl: 'url', location: { coordinates: baseLocation.coordinates } } }, app: { get: () => null } };
  res = mockRes();
  await updateIssueStatus(req, res);
  const updated2 = await Issue.findById(issue2._id);
  assert(updated2.status === 'Resolved', 'Ward Admin can resolve own ward issue');

  // Ward Admin try to Verify -> Should fail
  req = { user: { id: new mongoose.Types.ObjectId(), role: 'ward_admin', wardId: wardId }, params: { id: issue2._id }, body: { status: 'Verified/Closed' }, app: { get: () => null } };
  res = mockRes();
  await updateIssueStatus(req, res);
  assert(res.statusCode === 403, 'Ward Admin cannot verify work');

  // TEST 4: Zone Admin Authorization
  // Try to verify issue in wrong zone -> Should fail
  req = { user: { id: new mongoose.Types.ObjectId(), role: 'district_admin', zoneId: zoneId2 }, params: { id: issue3._id }, body: { status: 'Verified/Closed' }, app: { get: () => null } };
  res = mockRes();
  await updateIssueStatus(req, res);
  assert(res.statusCode === 403, 'Zone Admin cross-zone verification rejected');

  // Try to verify issue in own zone -> Should succeed & give points!
  req = { user: { id: new mongoose.Types.ObjectId(), role: 'district_admin', zoneId: zoneId1 }, params: { id: issue3._id }, body: { status: 'Verified/Closed' }, app: { get: () => null } };
  res = mockRes();
  await updateIssueStatus(req, res);
  
  const updated3 = await Issue.findById(issue3._id);
  assert(updated3.status === 'Verified/Closed', 'Zone Admin can verify own zone issue');

  const updatedUser = await User.findById(user._id);
  assert(updatedUser.points === 10, 'Eligible reporter received +10 points on Admin Verification');

  // Duplicate reward test -> Should not give points again
  req = { user: { id: new mongoose.Types.ObjectId(), role: 'district_admin', zoneId: zoneId1 }, params: { id: issue3._id }, body: { status: 'Verified/Closed' }, app: { get: () => null } };
  res = mockRes();
  await updateIssueStatus(req, res);
  const updatedUser2 = await User.findById(user._id);
  assert(updatedUser2.points === 10, 'Duplicate reward prevented on repeated API request');

  console.log(`Tests finished. Passed: ${passed}, Failed: ${failed}`);
  await teardownDb();
}

runTests().catch(console.error);
