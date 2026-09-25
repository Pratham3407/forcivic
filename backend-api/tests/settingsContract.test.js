// Settings contract tests: GET /api/v1/settings returns the effective escalation
// config (shared/constants ESCALATION merged with any runtime overrides), and
// PUT persists overrides to the `escalation.defaults` Setting doc — super_admin
// only, with unknown keys / bad values rejected. Runs against mongodb-memory-server,
// so live data is never touched.
//   node tests/settingsContract.test.js

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  process.env.PINCODE_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'forcivic-settings-test-'));

  const mongoose = require('mongoose');
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const http = require('http');
  const express = require('express');
  const jwt = require('jsonwebtoken');
  const Admin = require('../models/Admin');
  const Setting = require('../models/Setting');
  const { requestId } = require('../middleware/requestId');
  const { errorHandler } = require('../middleware/errorMiddleware');
  const JWT_SECRET = require('../middleware/authMiddleware').JWT_SECRET;

  const superAdmin = await Admin.create({
    adminId: 'ADM-SETTINGS-SUPER',
    name: 'Settings Super',
    email: 'settings.super@test.in',
    password: 'X',
    role: 'super_admin',
    stateCode: 'JH',
  });
  const zoneAdmin = await Admin.create({
    adminId: 'ADM-SETTINGS-ZONE',
    name: 'Settings Zone',
    email: 'settings.zone1@test.in',
    password: 'X',
    role: 'district_admin',
    zoneId: new mongoose.Types.ObjectId(),
  });

  const sign = (admin) => jwt.sign(
    { id: admin._id.toString(), role: admin.role, email: admin.email, v: 1 },
    JWT_SECRET
  );

  const app = express();
  app.use(requestId);
  app.use(express.json());
  app.use('/api/v1/settings', require('../routes/settingsRoutes'));
  app.use((req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint not found', requestId: req.requestId } });
  });
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  const call = async (method, url, { token, body } = {}) => {
    const res = await fetch(`${base}${url}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => null);
    return { status: res.status, json };
  };

  let passed = 0;
  let failed = 0;
  const check = async (name, fn) => {
    try {
      await fn();
      passed += 1;
      console.log(`    ok  ${name}`);
    } catch (err) {
      failed += 1;
      console.log(`    FAIL ${name} :: ${err.message}`);
    }
  };

  await check('unauthenticated GET -> 401 NO_TOKEN', async () => {
    const r = await call('GET', '/api/v1/settings');
    assert.strictEqual(r.status, 401);
    assert.strictEqual(r.json.error.code, 'NO_TOKEN');
  });

  await check('super_admin GET -> effective config from shared/constants', async () => {
    const r = await call('GET', '/api/v1/settings', { token: sign(superAdmin) });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.data.key, 'escalation.defaults');
    assert.strictEqual(r.json.data.value.CRITICAL_UNRESOLVED_HOURS, 12);
    assert.strictEqual(r.json.data.value.CRITICAL_PRIORITY, 4.5);
    assert.strictEqual(r.json.data.value.DISPLAY_TZ, 'Asia/Kolkata');
  });

  await check('super_admin PUT persists override + sanitized response', async () => {
    const r = await call('PUT', '/api/v1/settings', {
      token: sign(superAdmin),
      body: { value: { CRITICAL_UNRESOLVED_HOURS: 14 } },
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.data.CRITICAL_UNRESOLVED_HOURS, 14);
    assert.strictEqual(r.json.data.CITY_BREACH_GRACE_HOURS, 24);
    const dup = await call('GET', '/api/v1/settings', { token: sign(superAdmin) });
    assert.strictEqual(dup.json.data.value.CRITICAL_UNRESOLVED_HOURS, 14);
  });

  await check('setting doc actually written for the SDK/controller', async () => {
    const doc = await Setting.findOne({ key: 'escalation.defaults' }).lean();
    assert.ok(doc, 'doc exists');
    assert.strictEqual(doc.value.CRITICAL_UNRESOLVED_HOURS, 14);
  });

  await check('district_admin PUT -> 403 FORBIDDEN (machine code, not 500)', async () => {
    const before = await Setting.findOne({ key: 'escalation.defaults' }).lean();
    const r = await call('PUT', '/api/v1/settings', {
      token: sign(zoneAdmin),
      body: { value: { CITY_INACTION_HOURS: 99 } },
    });
    assert.strictEqual(r.status, 403);
    assert.strictEqual(r.json.error.code, 'FORBIDDEN');
    assert.ok(r.json.error.requestId, 'requestId on 403');
    const after = await Setting.findOne({ key: 'escalation.defaults' }).lean();
    assert.deepStrictEqual(after.value, before.value, 'denied override not persisted');
  });

  await check('unknown key -> 400 VALIDATION_ERROR', async () => {
    const r = await call('PUT', '/api/v1/settings', {
      token: sign(superAdmin),
      body: { value: { SLA_WATER: 24 } },
    });
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.json.error.code, 'VALIDATION_ERROR');
  });

  await check('non-numeric value on a numeric key -> 400 VALIDATION_ERROR', async () => {
    const r = await call('PUT', '/api/v1/settings', {
      token: sign(superAdmin),
      body: { value: { CITY_INACTION_HOURS: 'soon' } },
    });
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.json.error.code, 'VALIDATION_ERROR');
  });

  await check('CRITICAL_PRIORITY clamped to 0..5', async () => {
    const r = await call('PUT', '/api/v1/settings', {
      token: sign(superAdmin),
      body: { value: { CRITICAL_PRIORITY: 7 } },
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.data.CRITICAL_PRIORITY, 5);
  });

  await check('restore override to defaults (no leakage)', async () => {
    const r = await call('PUT', '/api/v1/settings', {
      token: sign(superAdmin),
      body: { value: { CRITICAL_UNRESOLVED_HOURS: 12, CRITICAL_PRIORITY: 4.5 } },
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.data.CRITICAL_UNRESOLVED_HOURS, 12);
  });

  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongod.stop();

  console.log(`RESULT settingsContract: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error('SETTINGS_TEST_CRASH', err);
  process.exit(1);
});