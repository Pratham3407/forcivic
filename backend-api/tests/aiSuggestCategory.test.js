const assert = require('assert');
const http = require('http');
const express = require('express');
const jwt = require('jsonwebtoken');
const { requestId } = require('../middleware/requestId');
const { errorHandler } = require('../middleware/errorMiddleware');
const User = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET || 'forcivic_jwt_secret_dev_2026';

function buildApp() {
  const app = express();
  app.use(requestId);
  app.use(express.json());

  // Mount AI routes
  app.use('/api/v1/ai', require('../routes/aiRoutes'));

  app.use((req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Endpoint not found', requestId: req.requestId },
    });
  });

  app.use(errorHandler);
  return app;
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

async function withServer(app, fn) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function withMockAiService(handler, fn) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const orig = process.env.AI_SERVICE_URL;
  process.env.AI_SERVICE_URL = url;
  try {
    await fn(url);
  } finally {
    process.env.AI_SERVICE_URL = orig;
    await new Promise((resolve) => server.close(resolve));
  }
}

function createValidToken() {
  return jwt.sign({ id: 'u1', role: 'civilian', v: 1 }, JWT_SECRET);
}

// Mock User.findById for tests without Mongo connection
const origFindById = User.findById;
beforeTests = () => {
  User.findById = () => ({
    lean: async () => ({ _id: 'u1', isActive: true, tokenVersion: 1, role: 'civilian' }),
  });
};
afterTests = () => {
  User.findById = origFindById;
};

test('POST /api/v1/ai/suggest-category without token returns 401 NO_TOKEN', async () => {
  const app = buildApp();
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/v1/ai/suggest-category`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mediaUrl: 'https://test.com/photo.jpg' }),
    });
    assert.strictEqual(res.status, 401);
    const data = await res.json();
    assert.strictEqual(data.error.code, 'NO_TOKEN');
  });
});

test('POST /api/v1/ai/suggest-category with invalid token returns 401', async () => {
  const app = buildApp();
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/v1/ai/suggest-category`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer invalid.token.here',
      },
      body: JSON.stringify({ mediaUrl: 'https://test.com/photo.jpg' }),
    });
    assert.strictEqual(res.status, 401);
  });
});

test('POST /api/v1/ai/suggest-category with empty mediaUrl returns 400 INVALID_PARAMETERS', async () => {
  const token = createValidToken();
  const app = buildApp();
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/v1/ai/suggest-category`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ mediaUrl: '' }),
    });
    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert.strictEqual(data.error.code, 'INVALID_PARAMETERS');
  });
});

test('POST /api/v1/ai/suggest-category proxies successful AI response', async () => {
  const token = createValidToken();
  const mockHandler = (req, res) => {
    if (req.method === 'POST' && req.url === '/suggest-category') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          category: 'roads_infra',
          confidence: 0.88,
          alternatives: [{ category: 'traffic_parking', confidence: 0.35 }],
          threshold: 0.60,
        })
      );
    } else {
      res.writeHead(404);
      res.end();
    }
  };

  await withMockAiService(mockHandler, async () => {
    const app = buildApp();
    await withServer(app, async (base) => {
      const res = await fetch(`${base}/api/v1/ai/suggest-category`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mediaUrl: 'https://cdn.test/pothole.jpg',
          description: 'huge pothole',
        }),
      });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.category, 'roads_infra');
      assert.strictEqual(data.confidence, 0.88);
      assert.strictEqual(data.threshold, 0.60);
      assert.strictEqual(data.alternatives.length, 1);
    });
  });
});

test('POST /api/v1/ai/suggest-category returns 200 with no suggestion if AI service down (never 5xx)', async () => {
  const token = createValidToken();
  const origUrl = process.env.AI_SERVICE_URL;
  process.env.AI_SERVICE_URL = 'http://127.0.0.1:59999'; // unreachable port

  try {
    const app = buildApp();
    await withServer(app, async (base) => {
      const res = await fetch(`${base}/api/v1/ai/suggest-category`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ mediaUrl: 'https://cdn.test/test.jpg' }),
      });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.category, null);
      assert.strictEqual(data.confidence, 0);
      assert.deepStrictEqual(data.alternatives, []);
      assert.strictEqual(data.threshold, 0.60);
    });
  } finally {
    process.env.AI_SERVICE_URL = origUrl;
  }
});

test('POST /api/v1/ai/suggest-category returns 200 with no suggestion if AI service returns 500 error', async () => {
  const token = createValidToken();
  const mockHandler = (req, res) => {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ detail: 'Internal model crash' }));
  };

  await withMockAiService(mockHandler, async () => {
    const app = buildApp();
    await withServer(app, async (base) => {
      const res = await fetch(`${base}/api/v1/ai/suggest-category`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ mediaUrl: 'https://cdn.test/test.jpg' }),
      });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.category, null);
      assert.strictEqual(data.confidence, 0);
    });
  });
});

async function run() {
  beforeTests();
  let passed = 0;
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      passed += 1;
      console.log(`    ok  ${name}`);
    } catch (err) {
      failed += 1;
      console.error(`    FAIL  ${name}`);
      console.error(err);
    }
  }
  afterTests();
  console.log(`RESULT aiSuggestCategory: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

run();
