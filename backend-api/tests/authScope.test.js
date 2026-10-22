const assert = require('assert');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Admin = require('../models/Admin');
const { optionalProtect, JWT_SECRET } = require('../middleware/authMiddleware');

let mongoServer;

function runOptionalProtect(token) {
  return new Promise((resolve) => {
    const req = { headers: { authorization: `Bearer ${token}` } };
    optionalProtect(req, {}, () => resolve(req));
  });
}

async function main() {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const oldZoneId = new mongoose.Types.ObjectId();
  const newZoneId = new mongoose.Types.ObjectId();
  const admin = await Admin.create({
    adminId: 'SCOPE-TEST',
    name: 'Scope Test Admin',
    email: 'scope-test@forlok.test',
    password: 'secret123',
    role: 'district_admin',
    stateCode: 'GJ',
    cityId: new mongoose.Types.ObjectId(),
    zoneId: newZoneId,
    tokenVersion: 1,
  });

  const token = jwt.sign({
    id: admin._id,
    role: 'district_admin',
    zoneId: oldZoneId,
    v: 1,
  }, JWT_SECRET);

  const request = await runOptionalProtect(token);
  assert.strictEqual(String(request.user.zoneId), String(newZoneId));

  await Admin.updateOne({ _id: admin._id }, { $set: { tokenVersion: 2 } });
  const expiredScopeRequest = await runOptionalProtect(token);
  assert.strictEqual(expiredScopeRequest.user, undefined);

  console.log('authScope.test.js: passed');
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
