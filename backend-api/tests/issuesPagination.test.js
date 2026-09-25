// GET /api/v1/issues pagination contract: opt-in (page/limit) pagination
// returns an envelope { success, data, pagination }, while the no-params call
// keeps the legacy bare array for the mobile feed/map. Runs against
// mongodb-memory-server, so live data is never touched.
//   node tests/issuesPagination.test.js

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  process.env.PINCODE_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'forcivic-pagination-test-'));

  const mongoose = require('mongoose');
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const http = require('http');
  const express = require('express');
  const Issue = require('../models/Issue');
  const { requestId } = require('../middleware/requestId');
  const { errorHandler } = require('../middleware/errorMiddleware');

  for (let i = 0; i < 12; i++) {
    await Issue.create({
      ticketId: `PAG-${String(i + 1).padStart(3, '0')}`,
      title: `Pagination issue ${i + 1}`,
      description: 'seed',
      category: 'Roads & Pavements',
      categoryId: 'roads',
      locationName: 'Seed location',
      pincode: '834001',
      department: 'DC Office',
      priorityScore: i + 1,
      location: { type: 'Point', coordinates: [85 + i * 0.01, 23 + i * 0.01] },
      reportedBy: { userId: new mongoose.Types.ObjectId(), name: 'Tester' },
    }).catch((err) => {
      if (!err.code !== 11000) throw err;
    });
  }

  const app = express();
  app.use(requestId);
  app.use(express.json());
  app.use('/api/v1/issues', require('../routes/issueRoutes'));
  app.use((req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint not found', requestId: req.requestId } });
  });
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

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

  await check('no page/limit -> legacy bare array, all docs', async () => {
    const res = await fetch(`${base}/api/v1/issues`);
    const json = await res.json();
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(json));
    assert.strictEqual(json.length, 12);
  });

  await check('limit only -> envelope, page defaults to 1', async () => {
    const res = await fetch(`${base}/api/v1/issues?limit=5`);
    const json = await res.json();
    assert.strictEqual(json.success, true);
    assert.strictEqual(json.data.length, 5);
    assert.deepStrictEqual(json.pagination, {
      page: 1,
      limit: 5,
      total: 12,
      totalPages: 3,
      hasMore: true,
    });
  });

  await check('page+limit -> slicing and hasMore flags', async () => {
    const first = await (await fetch(`${base}/api/v1/issues?page=1&limit=5`)).json();
    assert.strictEqual(first.data.length, 5);
    assert.strictEqual(first.pagination.hasMore, true);
    const last = await (await fetch(`${base}/api/v1/issues?page=3&limit=5`)).json();
    assert.strictEqual(last.data.length, 2);
    assert.strictEqual(last.pagination.totalPages, 3);
    assert.strictEqual(last.pagination.hasMore, false);
    const beyond = await (await fetch(`${base}/api/v1/issues?page=99&limit=5`)).json();
    assert.strictEqual(beyond.data.length, 0);
    assert.strictEqual(beyond.pagination.hasMore, false);
  });

  await check('paginated rows sorted by priorityScore desc, enriched (reportedAt)', async () => {
    const json = await (await fetch(`${base}/api/v1/issues?limit=3`)).json();
    const scores = json.data.map((i) => i.priorityScore);
    assert.deepStrictEqual(scores, [...scores].sort((a, b) => b - a));
    assert.ok(json.data[0].reportedAt);
  });

  await check('page=0 -> 400 VALIDATION_ERROR', async () => {
    const res = await fetch(`${base}/api/v1/issues?page=0&limit=5`);
    const json = await res.json();
    assert.strictEqual(res.status, 400);
    assert.strictEqual(json.error.code, 'VALIDATION_ERROR');
  });

  await check('limit 0/101/abc -> 400 VALIDATION_ERROR', async () => {
    for (const bad of ['0', '101', 'abc']) {
      const res = await fetch(`${base}/api/v1/issues?limit=${bad}`);
      const json = await res.json();
      assert.strictEqual(res.status, 400);
      assert.strictEqual(json.error.code, 'VALIDATION_ERROR');
    }
  });

  await check('filters compose with pagination', async () => {
    const json = await (await fetch(`${base}/api/v1/issues?status=Reported&limit=4`)).json();
    assert.strictEqual(json.data.length, 4);
    assert.strictEqual(json.pagination.total, 12);
    assert.ok(json.data.every((i) => i.status === 'Reported'));
  });

  await mongoose.disconnect();
  await mongod.stop();
  server.close();

  console.log(`\nissuesPagination: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
})();