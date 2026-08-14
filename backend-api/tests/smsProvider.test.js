// SMS provider unit tests. The provider module reads env at require time, so
// every case runs in its own child process with a tailored environment. A mock
// Fast2SMS gateway (HTTP server in the parent) stands in for the real API.
//   node tests/smsProvider.test.js

if (process.argv.includes('--child')) {
  const assert = require('assert');
  const sms = require('../utils/smsProvider');
  const caseName = process.argv[process.argv.indexOf('--child') + 1];

  (async () => {
    let result;
    try {
      if (caseName === 'demo') {
        assert.strictEqual(sms.isRealProvider(), false);
        const r = await sms.sendOtp('9000000001', '123456');
        assert.strictEqual(r.demo, true);
        assert.strictEqual(r.code, '123456');
        result = 'demo: {ok,demo,code} returned, no gateway call';
      } else if (caseName === 'missing-key') {
        assert.strictEqual(sms.isRealProvider(), true);
        await assert.rejects(() => sms.sendOtp('9000000001', '123456'), /FAST2SMS_API_KEY is not set/);
        result = 'throws without API key';
      } else if (caseName === 'happy') {
        const r = await sms.sendOtp('9000000001', '654321');
        assert.strictEqual(r.ok, true);
        assert.strictEqual(r.provider, 'fast2sms');
        assert.strictEqual(r.demo, undefined, 'code must NOT leak in real mode');
        assert.strictEqual(r.code, undefined, 'code must NOT leak in real mode');
        result = 'real delivery: {ok, provider:fast2sms}, no code leak';
      } else if (caseName === 'sender-id') {
        const r = await sms.sendOtp('9000000001', '654321');
        assert.strictEqual(r.ok, true);
        result = 'real delivery with sender_id';
      } else if (caseName === 'rejected') {
        await assert.rejects(() => sms.sendOtp('9000000001', '123456'), /SMS gateway rejected the request/);
        result = 'gateway 400 surfaces as a clear error';
      } else if (caseName === 'timeout') {
        await assert.rejects(() => sms.sendOtp('9000000001', '123456'), /timed out/);
        result = 'gateway timeout aborts after 600ms';
      } else {
        result = `unknown case ${caseName}`;
        process.exitCode = 1;
      }
    } catch (err) {
      result = `unexpected: ${err.message}`;
      process.exitCode = 1;
    }
    console.log(`RESULT ${result}`);
    process.exit(process.exitCode || 0);
  })();
} else {
  const http = require('http');
  const { spawn } = require('child_process');
  const path = require('path');

  let passed = 0;
  let failed = 0;

  function runCase(name, envOverrides, serverUrl) {
    return new Promise((resolve) => {
      const env = {
        ...process.env,
        SMS_PROVIDER: 'none',
        SMS_DEMO_MODE: '0',
        ...envOverrides,
      };
      if (serverUrl) env.FAST2SMS_URL = serverUrl;
      const child = spawn(process.execPath, [path.join(__dirname, 'smsProvider.test.js'), '--child', name], { env });
      let out = '';
      child.stdout.on('data', (c) => { out += c; });
      child.on('close', (code) => {
        if (code === 0) {
          passed += 1;
          console.log(`  ok  ${name}: ${out.trim().split('\n').pop()}`);
        } else {
          failed += 1;
          console.log(`FAIL  ${name}: ${out.trim()}`);
        }
        resolve();
      });
    });
  }

  const requests = []; // captured by the mock gateway
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      requests.push({ url: req.url, auth: req.headers.authorization, body: body ? JSON.parse(body) : null });
      if (req.url.startsWith('/reject')) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ return: false, message: 'Invalid API Key' }));
      } else if (req.url.startsWith('/hang')) {
        // never respond — the child must abort via its own timeout
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ return: true, request_id: 'mock-1', message: 'OTP sent successfully' }));
      }
    });
  });

  server.listen(0, '127.0.0.1', async () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    await runCase('demo', {}, base);
    await runCase('missing-key', { SMS_PROVIDER: 'fast2sms' }, base);
    await runCase('happy', { SMS_PROVIDER: 'fast2sms', FAST2SMS_API_KEY: 'test-key-123', SMS_REQUEST_TIMEOUT_MS: '2000' }, `${base}/gateway`);
    await runCase('sender-id', { SMS_PROVIDER: 'fast2sms', FAST2SMS_API_KEY: 'test-key-123', FAST2SMS_SENDER_ID: 'FORLOK' }, `${base}/gateway2`);
    await runCase('rejected', { SMS_PROVIDER: 'fast2sms', FAST2SMS_API_KEY: 'bad-key', SMS_REQUEST_TIMEOUT_MS: '2000' }, `${base}/reject`);
    await runCase('timeout', { SMS_PROVIDER: 'fast2sms', FAST2SMS_API_KEY: 'test-key-123', SMS_REQUEST_TIMEOUT_MS: '600' }, `${base}/hang`);

    const gw = requests.find((r) => r.url === '/gateway');
    if (gw && gw.auth === 'test-key-123' && gw.body.route === 'otp' && /^\d{6}$/.test(gw.body.variables_values) && gw.body.numbers === '9000000001') {
      passed += 1;
      console.log('  ok  gateway request shape (route otp, auth header, 6-digit code, numbers)');
    } else {
      failed += 1;
      console.log(`FAIL  gateway request shape :: ${JSON.stringify(gw)}`);
    }
    const gw2 = requests.find((r) => r.url === '/gateway2');
    if (gw2 && gw2.body.sender_id === 'FORLOK') {
      passed += 1;
      console.log('  ok  sender_id forwarded when configured');
    } else {
      failed += 1;
      console.log(`FAIL  sender_id forwarding :: ${JSON.stringify(gw2)}`);
    }
    if (requests.some((r) => r.url === '/reject')) {
      passed += 1;
      console.log('  ok  rejected request reached the gateway (child asserted the throw)');
    } else {
      failed += 1;
      console.log('FAIL  rejected request never reached the gateway');
    }

    server.close();
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
  });
}
