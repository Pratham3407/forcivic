// Error contract tests: every error response (middleware-mapped or a JSON 404
// catch-all) must carry the standard `{ error: { code, message, requestId } }`
// shape plus the X-Request-Id header, so both clients can parse failures. No
// DB needed — mounts a throwaway Express app on an ephemeral port.
//   node tests/errorContract.test.js

const assert = require('assert');
const http = require('http');
const express = require('express');
const { requestId } = require('../middleware/requestId');
const { errorHandler } = require('../middleware/errorMiddleware');

function buildApp() {
  const app = express();
  app.use(requestId);
  app.use(express.json());

  app.get('/boom', (req, res, next) => {
    res.status(400);
    next(Object.assign(new Error('Nope'), { code: 'VALIDATION_ERROR' }));
  });

  app.get('/cast', (req, res, next) => {
    const err = new Error('Cast to ObjectId failed');
    err.name = 'CastError';
    next(err);
  });

  app.get('/dup', (req, res, next) => {
    const err = new Error('duplicate key error');
    err.code = 11000;
    next(err);
  });

  app.get('/ok', (req, res) => res.json({ fine: true }));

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

test('unknown route -> JSON 404 with code + requestId', async () => {
  await withServer(buildApp(), async (base) => {
    const res = await fetch(`${base}/api/v1/does/not/exist`, { headers: { Accept: 'application/json' } });
    assert.strictEqual(res.status, 404);
    assert.ok(res.headers.get('x-request-id'), 'X-Request-Id header present');
    const body = await res.json();
    assert.strictEqual(body.error.code, 'NOT_FOUND');
    assert.strictEqual(body.error.requestId, res.headers.get('x-request-id'));
  });
});

test('controller-thrown coded error keeps its code + requestId', async () => {
  await withServer(buildApp(), async (base) => {
    const res = await fetch(`${base}/boom`);
    assert.strictEqual(res.status, 400);
    const body = await res.json();
    assert.strictEqual(body.error.code, 'VALIDATION_ERROR');
    assert.strictEqual(body.error.message, 'Nope');
    assert.strictEqual(body.error.requestId, res.headers.get('x-request-id'));
  });
});

test('Mongoose CastError -> 400 INVALID_ID with friendly copy', async () => {
  await withServer(buildApp(), async (base) => {
    const res = await fetch(`${base}/cast`);
    assert.strictEqual(res.status, 400);
    const body = await res.json();
    assert.strictEqual(body.error.code, 'INVALID_ID');
    assert.strictEqual(body.error.message, 'Invalid identifier provided');
    assert.ok(!/Cast to ObjectId/.test(body.error.message));
  });
});

test('duplicate key (11000) -> 409 DUPLICATE_ENTRY', async () => {
  await withServer(buildApp(), async (base) => {
    const res = await fetch(`${base}/dup`);
    assert.strictEqual(res.status, 409);
    const body = await res.json();
    assert.strictEqual(body.error.code, 'DUPLICATE_ENTRY');
  });
});

test('successful response also carries X-Request-Id', async () => {
  await withServer(buildApp(), async (base) => {
    const res = await fetch(`${base}/ok`);
    assert.strictEqual(res.status, 200);
    assert.ok(res.headers.get('x-request-id'));
    assert.deepStrictEqual(await res.json(), { fine: true });
  });
});

(async () => {
  let passed = 0;
  let failed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      passed += 1;
      console.log(`    ok  ${t.name}`);
    } catch (err) {
      failed += 1;
      console.log(`    FAIL ${t.name} :: ${err.message}`);
    }
  }
  console.log(`RESULT errorContract: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();