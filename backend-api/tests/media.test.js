// Media upload endpoint tests. The storage modules read env at require time, so
// every env combination runs in its own child process (smsProvider.test.js
// pattern). No MongoDB needed: /media auth only verifies the JWT. Zero new
// dependencies — Node 22 global fetch/FormData/Blob build the multipart bodies
// and tiny magic-byte-correct buffers stand in for real media files.
//   node tests/media.test.js

if (process.argv.includes('--child')) {
  const group = process.argv[process.argv.indexOf('--child') + 1];

  const assert = require('assert');
  const path = require('path');
  const fs = require('fs');
  const jwt = require('jsonwebtoken');
  const express = require('express');
  const { JWT_SECRET } = require('../middleware/authMiddleware');
  const { sniffMediaType } = require('../utils/mediaSniff');

  const civilToken = jwt.sign({ id: 'media-test-user', role: 'civilian' }, JWT_SECRET);
  const adminToken = jwt.sign({ id: 'media-test-admin', role: 'district_admin' }, JWT_SECRET);

  // Production `protect` now requires a live-account lookup (Phase 2 RBAC), but
  // the media groups mount the router with NO database connection and only test
  // upload validation. Stub protect to the legacy signature-only behavior in
  // those groups (authorize stays untouched). Account-level identity enforcement
  // is covered by verify-suite.js and the Phase 2 scope/escalation tests.
  function stubProtectForNoDb() {
    const authMiddleware = require('../middleware/authMiddleware');
    authMiddleware.protect = (req, res, next) => {
      const token =
        req.headers.authorization && req.headers.authorization.startsWith('Bearer')
          ? req.headers.authorization.split(' ')[1]
          : null;
      if (!token) {
        res.status(401);
        return next(new Error('Not authorized, no token provided'));
      }
      try {
        const decoded = jwt.verify(token, authMiddleware.JWT_SECRET);
        req.user = { id: decoded.id, role: decoded.role };
        return next();
      } catch (err) {
        res.status(401);
        return next(new Error('Not authorized, token failed'));
      }
    };
  }

  // ---- Magic-byte-correct fixtures (no real media needed) ----
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]), Buffer.alloc(512)]);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]), Buffer.alloc(512)]);
  const gif = Buffer.concat([Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]), Buffer.alloc(512)]);
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(512)]);
  const mp4 = Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(512)]);
  const mov = Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18]), Buffer.from('ftypqt  '), Buffer.alloc(512)]);
  const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(512)]);
  const exe = Buffer.concat([Buffer.from([0x4d, 0x5a]), Buffer.alloc(512)]); // 'MZ'
  const txt = Buffer.from('not media at all');

  const tests = [];
  function test(name, fn) {
    tests.push({ name, fn });
  }

  async function runTests() {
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
    console.log(`RESULT ${group}: ${passed} passed, ${failed} failed`);
    return failed;
  }

  (async () => {
    let failed = 0;
    if (group === 'pure') {
      // ---- Pure helpers (no HTTP) ----
      const mediaStorage = require('../utils/mediaStorage');
      const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

      test('sniffMediaType identifies all 7 allowed formats', () => {
        assert.deepStrictEqual(sniffMediaType(jpeg), { mimeType: 'image/jpeg', type: 'image', ext: '.jpg' });
        assert.deepStrictEqual(sniffMediaType(png), { mimeType: 'image/png', type: 'image', ext: '.png' });
        assert.deepStrictEqual(sniffMediaType(gif), { mimeType: 'image/gif', type: 'image', ext: '.gif' });
        assert.deepStrictEqual(sniffMediaType(webp), { mimeType: 'image/webp', type: 'image', ext: '.webp' });
        assert.deepStrictEqual(sniffMediaType(mp4), { mimeType: 'video/mp4', type: 'video', ext: '.mp4' });
        assert.deepStrictEqual(sniffMediaType(mov), { mimeType: 'video/quicktime', type: 'video', ext: '.mov' });
        assert.deepStrictEqual(sniffMediaType(webm), { mimeType: 'video/webm', type: 'video', ext: '.webm' });
      });

      test('sniffMediaType rejects non-media content', () => {
        assert.strictEqual(sniffMediaType(exe), null);
        assert.strictEqual(sniffMediaType(txt), null);
        assert.strictEqual(sniffMediaType(Buffer.alloc(0)), null);
        assert.strictEqual(sniffMediaType(null), null);
        assert.strictEqual(sniffMediaType(Buffer.from([0xff, 0xd8])), null); // truncated header
      });

      test('buildUploadOptions: folders per type, explicit resource_type, secure', () => {
        const img = mediaStorage.buildUploadOptions('image');
        assert.strictEqual(img.folder, 'forlok/issues/images');
        assert.strictEqual(img.resource_type, 'image');
        assert.strictEqual(img.secure, true);
        assert.match(img.public_id, uuidRe);
        const vid = mediaStorage.buildUploadOptions('video');
        assert.strictEqual(vid.folder, 'forlok/issues/videos');
        assert.strictEqual(vid.resource_type, 'video');
      });

      test('buildUploadOptions: unique public ids per upload', () => {
        const a = mediaStorage.buildUploadOptions('image').public_id;
        const b = mediaStorage.buildUploadOptions('image').public_id;
        assert.notStrictEqual(a, b);
      });

      test('withDeliveryParams appends params to image urls', () => {
        assert.strictEqual(
          mediaStorage.withDeliveryParams('https://res.cloudinary.com/x/image/upload/v1/a'),
          'https://res.cloudinary.com/x/image/upload/v1/a?f_auto,q_auto'
        );
        assert.strictEqual(
          mediaStorage.withDeliveryParams('https://x/a.jpg?foo=1'),
          'https://x/a.jpg?foo=1&f_auto,q_auto'
        );
        assert.strictEqual(mediaStorage.withDeliveryParams(null), null);
      });

      test('videoThumbnailUrl builds a first-frame poster for cloudinary videos', () => {
        const video = {
          type: 'video',
          storage: 'cloudinary',
          url: 'https://res.cloudinary.com/dapmrzaaj/video/upload/v1786795939/forlok/issues/videos/eb0bcdc3-4206-4aed-a2a1-2f0e437bbe7c',
        };
        assert.strictEqual(
          mediaStorage.videoThumbnailUrl(video),
          'https://res.cloudinary.com/dapmrzaaj/video/upload/v1786795939/forlok/issues/videos/eb0bcdc3-4206-4aed-a2a1-2f0e437bbe7c.jpg?f_auto,q_auto'
        );
      });

      test('videoThumbnailUrl strips a format suffix and query string before appending .jpg', () => {
        const video = {
          type: 'video',
          storage: 'cloudinary',
          url: 'https://res.cloudinary.com/dapmrzaaj/video/upload/v1786795939/forlok/issues/videos/eb0bcdc3-4206-4aed-a2a1-2f0e437bbe7c.mp4?x-some=param',
        };
        assert.strictEqual(
          mediaStorage.videoThumbnailUrl(video),
          'https://res.cloudinary.com/dapmrzaaj/video/upload/v1786795939/forlok/issues/videos/eb0bcdc3-4206-4aed-a2a1-2f0e437bbe7c.jpg?f_auto,q_auto'
        );
        const transformed = {
          type: 'video',
          storage: 'cloudinary',
          url: 'https://res.cloudinary.com/dapmrzaaj/video/upload/vc_h264/q_auto/v1786795939/forlok/issues/videos/eb0bcdc3-4206-4aed-a2a1-2f0e437bbe7c.webm',
        };
        assert.strictEqual(
          mediaStorage.videoThumbnailUrl(transformed),
          'https://res.cloudinary.com/dapmrzaaj/video/upload/v1786795939/forlok/issues/videos/eb0bcdc3-4206-4aed-a2a1-2f0e437bbe7c.jpg?f_auto,q_auto'
        );
      });

      test('withH264Delivery injects vc_h264 and is idempotent', () => {
        const url = 'https://res.cloudinary.com/dapmrzaaj/video/upload/v1786795939/forlok/issues/videos/eb0bcdc3-4206-4aed-a2a1-2f0e437bbe7c.mp4';
        const once = mediaStorage.withH264Delivery(url);
        assert.strictEqual(
          once,
          'https://res.cloudinary.com/dapmrzaaj/video/upload/vc_h264/v1786795939/forlok/issues/videos/eb0bcdc3-4206-4aed-a2a1-2f0e437bbe7c.mp4'
        );
        assert.strictEqual(mediaStorage.withH264Delivery(once), once);
        assert.strictEqual(mediaStorage.withH264Delivery('https://res.cloudinary.com/x/image/upload/v1/a'), 'https://res.cloudinary.com/x/image/upload/v1/a');
        assert.strictEqual(mediaStorage.withH264Delivery(null), null);
      });

      test('videoDeliveryUrl returns an H.264 delivery url for cloudinary videos only', () => {
        assert.strictEqual(
          mediaStorage.videoDeliveryUrl({
            type: 'video',
            storage: 'cloudinary',
            url: 'https://res.cloudinary.com/dapmrzaaj/video/upload/v1786795939/forlok/issues/videos/x.mp4?foo=1',
          }),
          'https://res.cloudinary.com/dapmrzaaj/video/upload/vc_h264/v1786795939/forlok/issues/videos/x.mp4?foo=1'
        );
        assert.strictEqual(mediaStorage.videoDeliveryUrl({ type: 'video', storage: 'local', url: 'http://x/u/v.mp4' }), null);
        assert.strictEqual(mediaStorage.videoDeliveryUrl({ type: 'image', storage: 'cloudinary', url: 'https://x/i' }), null);
      });

      test('videoThumbnailUrl returns null for images, local videos and bad input', () => {
        assert.strictEqual(mediaStorage.videoThumbnailUrl({ type: 'image', storage: 'cloudinary', url: 'https://x/i' }), null);
        assert.strictEqual(mediaStorage.videoThumbnailUrl({ type: 'video', storage: 'local', url: 'http://x/u/v.mp4' }), null);
        assert.strictEqual(mediaStorage.videoThumbnailUrl({ type: 'video', storage: 'cloudinary' }), null);
        assert.strictEqual(mediaStorage.videoThumbnailUrl({ type: 'video', storage: 'cloudinary', url: 'https://x/no-version.mp4' }), null);
        assert.strictEqual(mediaStorage.videoThumbnailUrl(null), null);
      });

      failed = await runTests();
    } else if (group === 'pure-no-delivery-params') {
      // Env for this child: MEDIA_IMAGE_DELIVERY_PARAMS=''
      const mediaStorage = require('../utils/mediaStorage');
      test('withDeliveryParams returns url unchanged when params disabled', () => {
        assert.strictEqual(mediaStorage.withDeliveryParams('https://x/a.jpg'), 'https://x/a.jpg');
      });
      failed = await runTests();
    } else if (group === 'config-empty' || group === 'config-malformed') {
      // ---- Cloudinary requested but not configured ----
      const mediaStorage = require('../utils/mediaStorage');
      test('assertConfigured throws a clear error', () => {
        assert.throws(() => mediaStorage.assertConfigured(), /CLOUDINARY_URL/);
      });
      // These groups mount the media router WITHOUT any database connection; the
      // shared stubProtectForNoDb (defined in child scope) restores the legacy
      // signature-only protect so upload validation stays the suite's focus.
      stubProtectForNoDb();

      const app = express();
      app.use('/api/v1/media', require('../routes/mediaRoutes'));
      app.use(require('../middleware/errorMiddleware').errorHandler);
      const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
      });
      const base = `http://127.0.0.1:${server.address().port}`;

      const form = new FormData();
      form.append('files', new Blob([jpeg], { type: 'image/jpeg' }), 'a.jpg');
      test('route returns 503 MEDIA_STORAGE_UNAVAILABLE (no silent local fallback)', async () => {
        const res = await fetch(`${base}/api/v1/media`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${civilToken}` },
          body: form,
        });
        const json = await res.json();
        assert.strictEqual(res.status, 503);
        assert.strictEqual(json.error.code, 'MEDIA_STORAGE_UNAVAILABLE');
      });
      failed = await runTests();
      server.close();
    } else {
      // ---- HTTP groups: local (default) and cloudinary (fake adapter) ----
      const createdFiles = [];
      if (group === 'cloudinary') {
        // Patch the storage seam BEFORE routes are required, so the controller's
        // destructured references pick up the fakes. No real Cloudinary SDK call
        // is ever made in tests.
        const mediaStorage = require('../utils/mediaStorage');
        const destroyed = [];
        const uploadCalls = [];
        const createdPublicIds = [];
        mediaStorage.uploadToCloudinary = async (buffer, mimeType, type) => {
          uploadCalls.push({ mimeType, type, size: buffer.length });
          const folder = type === 'video' ? 'forlok/issues/videos' : 'forlok/issues/images';
          const publicId = `${folder}/fake-${Math.random().toString(36).slice(2)}`;
          createdPublicIds.push(publicId);
          if (buffer.length > 1200) throw new Error('simulated storage failure');
          const url =
            type === 'image'
              ? `https://res.cloudinary.com/testcloud/image/upload/v1/${publicId}?f_auto,q_auto`
              : `https://res.cloudinary.com/testcloud/video/upload/v1/${publicId}`;
          return { url, publicId, storage: 'cloudinary' };
        };
        mediaStorage.destroyUploaded = async (items) => {
          destroyed.push(...items);
        };
        global.__mediaTest = { destroyed, uploadCalls, createdPublicIds };
      }
      // No DB is booted in the media HTTP groups — stub protect to signature-only
      // (see stubProtectForNoDb): upload validation is the suite's focus, while
      // account-level identity enforcement is covered by the verify-suite +
      // Phase 2 scope/escalation tests.
      stubProtectForNoDb();

      const app = express();
      app.use('/api/v1/media', require('../routes/mediaRoutes'));
      app.use(require('../middleware/errorMiddleware').errorHandler);
      const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
      });
      const base = `http://127.0.0.1:${server.address().port}`;

      async function upload(files, token) {
        const form = new FormData();
        for (const f of files) {
          form.append('files', new Blob([f.bytes], { type: f.mimeType }), f.name);
        }
        const res = await fetch(`${base}/api/v1/media`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: form,
        });
        const text = await res.text();
        let json = null;
        try {
          json = JSON.parse(text);
        } catch (err) {
          // non-JSON body — keep null
        }
        return { status: res.status, json, text };
      }

      const UPLOADS_DIR = require('../utils/mediaStorage').UPLOADS_DIR;

      if (group === 'explicit-local-with-url') {
        test('CLOUDINARY_URL present but MEDIA_STORAGE=local → explicit local mode wins', () => {
          const mediaStorage = require('../utils/mediaStorage');
          assert.doesNotThrow(() => mediaStorage.assertConfigured());
          assert.strictEqual(mediaStorage.storageMode(), 'local');
        });
      }

      // ---- Auth & request-level guards (identical in both modes) ----
      // (protect was stubbed above — see stubProtectForNoDb; the no-DB media
      //  groups validate upload handling, not the identity layer.)
      test('unauthenticated upload → 401', async () => {
        const r = await upload([{ bytes: jpeg, mimeType: 'image/jpeg', name: 'a.jpg' }], null);
        assert.strictEqual(r.status, 401);
      });

      test('non-civilian token → 403', async () => {
        const r = await upload([{ bytes: jpeg, mimeType: 'image/jpeg', name: 'a.jpg' }], adminToken);
        assert.strictEqual(r.status, 403);
      });

      test('no files → 400 NO_FILES', async () => {
        const r = await upload([], civilToken);
        assert.strictEqual(r.status, 400);
        assert.strictEqual(r.json.error.code, 'NO_FILES');
      });

      test('>6 files → 400 TOO_MANY_FILES', async () => {
        const files = Array.from({ length: 7 }, (_, i) => ({ bytes: jpeg, mimeType: 'image/jpeg', name: `f${i}.jpg` }));
        const r = await upload(files, civilToken);
        assert.strictEqual(r.status, 400);
        assert.strictEqual(r.json.error.code, 'TOO_MANY_FILES');
      });

      test('unsupported MIME → 400 INVALID_MEDIA_TYPE', async () => {
        const r = await upload([{ bytes: txt, mimeType: 'text/plain', name: 'a.txt' }], civilToken);
        assert.strictEqual(r.status, 400);
        assert.strictEqual(r.json.error.code, 'INVALID_MEDIA_TYPE');
      });

      test('executable bytes claimed as image/jpeg → 400 (magic-byte sniffing)', async () => {
        const r = await upload([{ bytes: exe, mimeType: 'image/jpeg', name: 'evil.jpg' }], civilToken);
        assert.strictEqual(r.status, 400);
        assert.strictEqual(r.json.error.code, 'INVALID_MEDIA_TYPE');
      });

      test('image >5 MB → 413 FILE_TOO_LARGE', async () => {
        const big = Buffer.concat([jpeg, Buffer.alloc(5 * 1024 * 1024 + 1)]);
        const r = await upload([{ bytes: big, mimeType: 'image/jpeg', name: 'big.jpg' }], civilToken);
        assert.strictEqual(r.status, 413);
        assert.strictEqual(r.json.error.code, 'FILE_TOO_LARGE');
      });

      test('video >50 MB → 413 FILE_TOO_LARGE', async () => {
        const big = Buffer.concat([mp4, Buffer.alloc(50 * 1024 * 1024 + 1)]);
        const r = await upload([{ bytes: big, mimeType: 'video/mp4', name: 'big.mp4' }], civilToken);
        assert.strictEqual(r.status, 413);
        assert.strictEqual(r.json.error.code, 'FILE_TOO_LARGE');
      });

      test('rejected requests leave no artifacts behind', async () => {
        const before = fs.readdirSync(UPLOADS_DIR).length;
        const big = Buffer.concat([jpeg, Buffer.alloc(5 * 1024 * 1024 + 1)]);
        await upload([{ bytes: jpeg, mimeType: 'image/jpeg', name: 'ok.jpg' }, { bytes: big, mimeType: 'image/jpeg', name: 'big.jpg' }], civilToken);
        assert.strictEqual(fs.readdirSync(UPLOADS_DIR).length, before);
      });

      if (group === 'cloudinary') {
        // ---- Cloudinary mode (fake adapter) ----
        test('valid image upload → 201 with secure https url + delivery params + storage metadata', async () => {
          const r = await upload([{ bytes: jpeg, mimeType: 'image/jpeg', name: 'evidence.jpg' }], civilToken);
          assert.strictEqual(r.status, 201);
          const f = r.json.files[0];
          assert.strictEqual(f.type, 'image');
          assert.strictEqual(f.storage, 'cloudinary');
          assert.strictEqual(f.mimeType, 'image/jpeg');
          assert.strictEqual(f.size, jpeg.length);
          assert.ok(f.filename === 'evidence.jpg');
          assert.ok(f.publicId.startsWith('forlok/issues/images/'));
          assert.ok(f.url.startsWith('https://res.cloudinary.com/'));
          assert.ok(f.url.includes('f_auto,q_auto'));
        });

        test('valid video upload → 201, plain https url (no delivery params), videos folder', async () => {
          const r = await upload([{ bytes: mov, mimeType: 'video/quicktime', name: 'clip.mov' }], civilToken);
          assert.strictEqual(r.status, 201);
          const f = r.json.files[0];
          assert.strictEqual(f.type, 'video');
          assert.strictEqual(f.storage, 'cloudinary');
          assert.strictEqual(f.mimeType, 'video/quicktime');
          assert.ok(f.publicId.startsWith('forlok/issues/videos/'));
          assert.ok(f.url.startsWith('https://res.cloudinary.com/'));
          assert.ok(!f.url.includes('f_auto,q_auto'));
        });

        test('multi-file upload → 201, all items, order preserved, distinct public ids', async () => {
          const r = await upload(
            [
              { bytes: png, mimeType: 'image/png', name: '1.png' },
              { bytes: gif, mimeType: 'image/gif', name: '2.gif' },
              { bytes: mp4, mimeType: 'video/mp4', name: '3.mp4' },
            ],
            civilToken
          );
          assert.strictEqual(r.status, 201);
          assert.strictEqual(r.json.files.length, 3);
          assert.deepStrictEqual(r.json.files.map((f) => f.type), ['image', 'image', 'video']);
          assert.strictEqual(r.json.files[0].mimeType, 'image/png');
          assert.strictEqual(r.json.files[1].mimeType, 'image/gif');
          assert.strictEqual(r.json.files[2].mimeType, 'video/mp4');
          assert.notStrictEqual(r.json.files[0].publicId, r.json.files[1].publicId);
          assert.notStrictEqual(r.json.files[1].publicId, r.json.files[2].publicId);
        });

        test('adapter receives sniffed canonical type + mime', async () => {
          const calls = global.__mediaTest.uploadCalls;
          assert.ok(calls.length >= 3);
          const last = calls[calls.length - 1];
          assert.strictEqual(last.type, 'video');
          assert.strictEqual(last.mimeType, 'video/mp4');
        });

        test('partial multi-file failure rolls back previously uploaded assets', async () => {
          const destroyedBefore = global.__mediaTest.destroyed.length;
          const idsBefore = global.__mediaTest.createdPublicIds.length;
          const r = await upload(
            [
              { bytes: jpeg, mimeType: 'image/jpeg', name: 'ok.jpg' },
              { bytes: Buffer.concat([jpeg, Buffer.alloc(1024)]), mimeType: 'image/jpeg', name: 'boom.jpg' },
            ],
            civilToken
          );
          assert.strictEqual(r.status, 500);
          const destroyed = global.__mediaTest.destroyed.slice(destroyedBefore);
          assert.strictEqual(destroyed.length, 1);
          assert.strictEqual(destroyed[0].publicId, global.__mediaTest.createdPublicIds[idsBefore]);
          assert.strictEqual(destroyed[0].storage, 'cloudinary');
          assert.strictEqual(destroyed[0].type, 'image');
        });

        test('no Cloudinary secret leakage in responses or errors', async () => {
          const ok = await upload([{ bytes: jpeg, mimeType: 'image/jpeg', name: 'a.jpg' }], civilToken);
          const bad = await upload([{ bytes: exe, mimeType: 'image/jpeg', name: 'a.jpg' }], civilToken);
          for (const r of [ok, bad]) {
            assert.ok(!r.text.includes('test_secret'), 'api secret leaked');
            assert.ok(!r.text.includes('test_key'), 'api key leaked');
            assert.ok(!r.text.includes('cloudinary://'), 'CLOUDINARY_URL leaked');
          }
        });
      } else {
        // ---- Local dev fallback mode ----
        test('valid image upload → 201, stored on disk, served under /uploads/', async () => {
          const r = await upload([{ bytes: jpeg, mimeType: 'image/jpeg', name: 'evidence.jpg' }], civilToken);
          assert.strictEqual(r.status, 201);
          const f = r.json.files[0];
          assert.strictEqual(f.type, 'image');
          assert.strictEqual(f.storage, 'local');
          assert.strictEqual(f.mimeType, 'image/jpeg');
          assert.strictEqual(f.size, jpeg.length);
          assert.strictEqual(f.filename, 'evidence.jpg');
          assert.ok(f.publicId === f.url.split('/').pop());
          assert.ok(f.url.includes('/uploads/'));
          assert.ok(f.url.endsWith('.jpg'));
          assert.ok(fs.existsSync(path.join(UPLOADS_DIR, f.publicId)), 'file must exist on disk');
          createdFiles.push(f.publicId);
        });

        test('valid video upload → 201 with canonical quicktime mime', async () => {
          const r = await upload([{ bytes: mov, mimeType: 'video/quicktime', name: 'clip.mov' }], civilToken);
          assert.strictEqual(r.status, 201);
          const f = r.json.files[0];
          assert.strictEqual(f.type, 'video');
          assert.strictEqual(f.mimeType, 'video/quicktime');
          assert.ok(f.url.endsWith('.mov'));
          assert.ok(fs.existsSync(path.join(UPLOADS_DIR, f.publicId)));
          createdFiles.push(f.publicId);
        });

        test('wrong filename extension but correct content → accepted (sniffer decides)', async () => {
          const r = await upload([{ bytes: png, mimeType: 'image/png', name: 'a.jpg' }], civilToken);
          assert.strictEqual(r.status, 201);
          assert.strictEqual(r.json.files[0].mimeType, 'image/png');
          createdFiles.push(r.json.files[0].publicId);
        });

        test('multi-file upload → 201, 1–6 limit respected, order preserved', async () => {
          const r = await upload(
            [
              { bytes: png, mimeType: 'image/png', name: '1.png' },
              { bytes: gif, mimeType: 'image/gif', name: '2.gif' },
              { bytes: webm, mimeType: 'video/webm', name: '3.webm' },
            ],
            civilToken
          );
          assert.strictEqual(r.status, 201);
          assert.strictEqual(r.json.files.length, 3);
          assert.deepStrictEqual(r.json.files.map((f) => f.type), ['image', 'image', 'video']);
          assert.strictEqual(r.json.files[2].mimeType, 'video/webm');
          for (const f of r.json.files) createdFiles.push(f.publicId);
        });

        test('no Cloudinary secret leakage in local-mode responses or errors', async () => {
          const ok = await upload([{ bytes: jpeg, mimeType: 'image/jpeg', name: 'a.jpg' }], civilToken);
          const bad = await upload([{ bytes: exe, mimeType: 'image/jpeg', name: 'a.jpg' }], civilToken);
          for (const r of [ok, bad]) {
            assert.ok(!r.text.toLowerCase().includes('cloudinary'), 'cloudinary leaked in local mode');
            assert.ok(!r.text.includes('cloudinary://'));
          }
        });
      }

      failed = await runTests();
      server.close();
      // Remove test artifacts from the shared dev uploads dir.
      for (const name of createdFiles) {
        try {
          fs.unlinkSync(path.join(UPLOADS_DIR, name));
        } catch (err) {
          // already gone — fine
        }
      }
    }
    process.exit(failed ? 1 : 0);
  })().catch((err) => {
    console.error(`FATAL ${group}:`, err.stack || err.message);
    process.exit(1);
  });
} else {
  const { spawn } = require('child_process');
  const path = require('path');

  let passed = 0;
  let failed = 0;

  function runGroup(name, envOverrides) {
    return new Promise((resolve) => {
      const env = { ...process.env };
      delete env.MEDIA_STORAGE;
      delete env.CLOUDINARY_URL;
      delete env.MEDIA_IMAGE_DELIVERY_PARAMS;
      Object.assign(env, envOverrides);
      const child = spawn(process.execPath, [path.join(__dirname, 'media.test.js'), '--child', name], { env });
      let out = '';
      child.stdout.on('data', (c) => { out += c; });
      child.stderr.on('data', (c) => { out += c; });
      child.on('close', (code) => {
        if (code === 0) {
          passed += 1;
          const last = out.trim().split('\n').pop();
          console.log(`  ok  ${name} :: ${last}`);
        } else {
          failed += 1;
          console.log(`FAIL  ${name}:\n${out.trim()}`);
        }
        resolve();
      });
    });
  }

  (async () => {
    await runGroup('pure', {});
    await runGroup('pure-no-delivery-params', { MEDIA_IMAGE_DELIVERY_PARAMS: '' });
    await runGroup('local', {});
    await runGroup('cloudinary', {
      MEDIA_STORAGE: 'cloudinary',
      CLOUDINARY_URL: 'cloudinary://test_key:test_secret@testcloud',
    });
    await runGroup('config-empty', { MEDIA_STORAGE: 'cloudinary', CLOUDINARY_URL: '' });
    await runGroup('config-malformed', { MEDIA_STORAGE: 'cloudinary', CLOUDINARY_URL: 'cloudinary://broken' });
    await runGroup('explicit-local-with-url', {
      MEDIA_STORAGE: 'local',
      CLOUDINARY_URL: 'cloudinary://test_key:test_secret@testcloud',
    });
    console.log(`\n${passed} groups passed, ${failed} groups failed`);
    process.exit(failed ? 1 : 0);
  })();
}

