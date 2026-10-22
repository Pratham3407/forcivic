const assert = require('assert');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Admin = require('../models/Admin');
const City = require('../models/City');
const Zone = require('../models/Zone');
const {
  getAdmins,
  createAdmin,
} = require('../controllers/adminController');

let mongoServer;

function response() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

async function invoke(controller, req) {
  const res = response();
  let nextError;
  await controller(req, res, (error) => {
    nextError = error;
  });
  return { res, nextError };
}

const polygon = (offset = 0) => ({
  type: 'Polygon',
  coordinates: [[
    [72.5 + offset, 22.5],
    [72.6 + offset, 22.5],
    [72.6 + offset, 22.6],
    [72.5 + offset, 22.6],
    [72.5 + offset, 22.5],
  ]],
});

async function main() {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const cityA = await City.create({ name: 'Admin Test A', stateCode: 'GJ', isActive: true });
  const cityB = await City.create({ name: 'Admin Test B', stateCode: 'GJ', isActive: true });
  const activeZone = await Zone.create({
    name: 'Active Zone',
    cityId: cityA._id,
    stateCode: 'GJ',
    boundary: polygon(),
    center: [72.55, 22.55],
    isActive: true,
  });
  const inactiveZone = await Zone.create({
    name: 'Inactive Zone',
    cityId: cityA._id,
    stateCode: 'GJ',
    boundary: polygon(1),
    center: [73.55, 22.55],
    isActive: false,
  });
  const mismatchedZone = await Zone.create({
    name: 'Mismatched Zone',
    cityId: cityB._id,
    stateCode: 'GJ',
    boundary: polygon(2),
    center: [74.55, 22.55],
    isActive: true,
  });

  const makeAdmin = async (adminId, cityId, zoneId) => Admin.create({
    adminId,
    name: adminId,
    email: `${adminId.toLowerCase()}@test.invalid`,
    password: 'secret123',
    role: 'district_admin',
    stateCode: 'GJ',
    cityId,
    zoneId,
    assignedArea: JSON.stringify(polygon()),
  });

  await makeAdmin('ZONE-ACTIVE', cityA._id, activeZone._id);
  await makeAdmin('ZONE-INACTIVE', cityA._id, inactiveZone._id);
  await makeAdmin('ZONE-MISSING', cityA._id, new mongoose.Types.ObjectId());
  await makeAdmin('ZONE-MISMATCHED', cityA._id, mismatchedZone._id);
  await makeAdmin('ZONE-CITY-B', cityB._id, mismatchedZone._id);

  const superAdmin = { role: 'super_admin', stateCode: 'GJ', id: new mongoose.Types.ObjectId() };
  const list = await invoke(getAdmins, {
    user: superAdmin,
    query: { role: 'district_admin', cityId: String(cityA._id) },
  });
  assert.strictEqual(list.nextError, undefined);
  assert.strictEqual(list.res.statusCode, 200);
  assert.strictEqual(list.res.body.length, 4);
  assert.ok(list.res.body.every((admin) => admin.cityId.toString() === cityA._id.toString()));
  assert.ok(list.res.body.every((admin) => admin.assignedArea === undefined));
  assert.strictEqual(list.res.body.find((admin) => admin.adminId === 'ZONE-ACTIVE').zoneStatus, 'active');
  assert.strictEqual(list.res.body.find((admin) => admin.adminId === 'ZONE-INACTIVE').zoneStatus, 'inactive');
  assert.strictEqual(list.res.body.find((admin) => admin.adminId === 'ZONE-MISSING').zoneStatus, 'missing');
  assert.strictEqual(list.res.body.find((admin) => admin.adminId === 'ZONE-MISMATCHED').zoneStatus, 'mismatched_city');

  const withArea = await invoke(getAdmins, {
    user: superAdmin,
    query: { role: 'district_admin', cityId: String(cityA._id), includeArea: 'true' },
  });
  assert.strictEqual(withArea.res.body.length, 4);
  assert.ok(withArea.res.body.every((admin) => typeof admin.assignedArea === 'string'));

  const unauthorized = await invoke(getAdmins, { user: { role: 'civilian' }, query: {} });
  assert.ok(unauthorized.nextError);
  assert.strictEqual(unauthorized.nextError.code, 'FORBIDDEN');

  const retryBody = {
    name: 'Retry City Admin',
    email: 'retry-city-1@test.invalid',
    password: 'secret123',
    role: 'city_admin',
    cityId: 'Retry City',
    assignedArea: JSON.stringify(polygon(3)),
  };
  await invoke(createAdmin, { user: superAdmin, body: retryBody });
  await invoke(createAdmin, {
    user: superAdmin,
    body: { ...retryBody, email: 'retry-city-2@test.invalid' },
  });
  const retryCity = await City.findOne({ name: 'Retry City', stateCode: 'GJ' });
  assert.ok(retryCity);
  assert.strictEqual(await Zone.countDocuments({ cityId: retryCity._id, name: 'Retry City Default Zone' }), 1);
  assert.strictEqual(retryCity.boundaryStatus, 'validated');
  assert.strictEqual(retryCity.boundarySource, 'admin_upload');

  const forbiddenCreate = await invoke(createAdmin, {
    user: { role: 'city_admin', stateCode: 'GJ', cityId: cityA._id },
    body: {
      name: 'Not Allowed',
      email: 'not-allowed@test.invalid',
      password: 'secret123',
      role: 'city_admin',
    },
  });
  assert.ok(forbiddenCreate.nextError);
  assert.strictEqual(forbiddenCreate.nextError.code, 'FORBIDDEN');

  console.log('adminController.test.js: passed');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });
