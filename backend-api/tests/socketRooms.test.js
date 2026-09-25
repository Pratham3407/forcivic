// Socket rooms + auth tests (Phase 2). Verifies roomsForAccount/roomsForIssue
// deliver exactly the right recipients, emitIssueEvent never broadcasts, the
// JWT + live-account authenticate path joins the right rooms, and the server
// source no longer contains any bare io.emit (broadcast) calls.
//   node tests/socketRooms.test.js

const assert = require('assert');
const fs = require('fs');
const path = require('path');

(async () => {
  const jwt = require('jsonwebtoken');
  const {
    roomsForAccount,
    roomsForIssue,
    emitIssueEvent,
    attachSocketAuth,
  } = require('../utils/socketRooms');
  const { SOCKET_EVENTS } = require('../../shared/constants');
  const { JWT_SECRET } = require('../middleware/authMiddleware');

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

  const uid = '64b000000000000000000001';

  await check('civilian joins only their user room', () => {
    assert.deepStrictEqual(
      roomsForAccount({ id: uid, role: 'civilian' }),
      [`user:${uid}`]
    );
  });

  await check('super_admin joins super + state room', () => {
    assert.deepStrictEqual(
      roomsForAccount({ id: uid, role: 'super_admin', stateCode: 'JH' }),
      [`user:${uid}`, 'super', 'state:JH']
    );
  });

  await check('city_admin joins their city room', () => {
    assert.deepStrictEqual(
      roomsForAccount({ id: uid, role: 'city_admin', cityId: 'C1' }),
      [`user:${uid}`, 'city:C1']
    );
  });

  await check('district_admin + worker join their zone room', () => {
    assert.deepStrictEqual(
      roomsForAccount({ id: uid, role: 'district_admin', zoneId: 'Z1' }),
      [`user:${uid}`, 'zone:Z1']
    );
    assert.deepStrictEqual(
      roomsForAccount({ id: uid, role: 'worker', zoneId: 'Z1' }),
      [`user:${uid}`, 'zone:Z1']
    );
  });

  await check('issue rooms: reporter + worker + zone + city + super', () => {
    const issue = {
      reportedBy: { userId: 'USR-1' },
      assignedWorker: { workerId: 'WRK-1' },
      zoneId: 'Z1',
      cityId: 'C1',
    };
    const rooms = roomsForIssue(issue);
    for (const expected of ['super', 'user:USR-1', 'worker:WRK-1', 'zone:Z1', 'city:C1']) {
      assert.ok(rooms.includes(expected), `${expected} present`);
    }
    assert.strictEqual(rooms.length, 5);
  });

  await check('minimal issue still reaches the super backstop', () => {
    assert.deepStrictEqual(roomsForIssue({ reportedBy: {} }), ['super']);
    assert.deepStrictEqual(roomsForIssue(null), [], 'null issue targets nothing');
  });

  await check('emitIssueEvent targets only the issue rooms, never broadcast', () => {
    const emitted = [];
    const io = {
      to(room) {
        return {
          emit(event, payload) {
            emitted.push({ room, event, payload });
          },
        };
      },
      emit() {
        throw new Error('global io.emit must not be used');
      },
    };
    const issue = { reportedBy: { userId: 'USR-1' }, zoneId: 'Z1', cityId: 'C1' };
    emitIssueEvent(io, SOCKET_EVENTS.ISSUE_UPDATED, { ok: true }, issue);
    const rooms = emitted.map((e) => e.room);
    assert.deepStrictEqual(rooms.sort(), ['city:C1', 'super', 'user:USR-1', 'zone:Z1'].sort());
    assert.ok(emitted.every((e) => e.event === SOCKET_EVENTS.ISSUE_UPDATED));
  });

  await check('no bare io.emit() left in server emitters', () => {
    const dir = path.join(__dirname, '..');
    for (const rel of ['controllers/issueController.js', 'cron/slaChecker.js']) {
      const src = fs.readFileSync(path.join(dir, rel), 'utf8');
      assert.ok(!/->\.emit\(/.test(src), `${rel}: no replacement artifact`);
      const lines = src.split('\n').map((l, i) => ({ l, i: i + 1 }));
      const bare = lines.filter(({ l }) => /io\.emit\(/.test(l));
      assert.deepStrictEqual(bare, [], `${rel} contains broadcast io.emit`);
    }
  });

  // --- DB-backed auth path (in-memory, never live data) ---
  const mongoose = require('mongoose');
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const Admin = require('../models/Admin');
  const User = require('../models/User');
  const admin = await Admin.create({
    adminId: 'ADM-SOCKET-SUPER',
    name: 'Socket Super',
    email: 'socket.super@test.in',
    password: 'X',
    role: 'super_admin',
    stateCode: 'JH',
  });
  const user = await User.create({
    name: 'Socket Civilian',
    contact: '9000000000',
  });
  const disabledAdmin = await Admin.create({
    adminId: 'ADM-SOCKET-OFF',
    name: 'Off Admin',
    email: 'socket.off@test.in',
    password: 'X',
    role: 'super_admin',
    isActive: false,
  });

  const makeSocket = () => {
    const s = {
      joined: [],
      emitted: [],
      handlers: {},
      user: undefined,
      join(room) { this.joined.push(room); },
      emit(event, payload) { this.emitted.push({ event, payload }); },
      on(event, cb) { this.handlers[event] = cb; },
    };
    return s;
  };
  const auth = (socket, token) => socket.handlers.authenticate(String(token));

  await check('valid admin token -> joins super + state + user rooms', async () => {
    const token = jwt.sign({ id: admin._id.toString(), role: 'super_admin', email: admin.email, v: 1 }, JWT_SECRET);
    const socket = makeSocket();
    attachSocketAuth(socket, null);
    await auth(socket, token);
    assert.deepStrictEqual(socket.joined.sort(), ['state:JH', 'super', `user:${admin._id}`].sort());
    const ok = socket.emitted.find((e) => e.event === SOCKET_EVENTS.AUTH_OK);
    assert.ok(ok, 'AUTH_OK emitted');
    assert.strictEqual(ok.payload.role, 'super_admin');
  });

  await check('valid civilian token -> joins only user room', async () => {
    const token = jwt.sign({ id: user._id.toString(), role: 'civilian', v: 1 }, JWT_SECRET);
    const socket = makeSocket();
    attachSocketAuth(socket, null);
    await auth(socket, token);
    assert.deepStrictEqual(socket.joined, [`user:${user._id}`]);
  });

  await check('deactivated account -> AUTH_FAILED, no rooms', async () => {
    const token = jwt.sign({ id: disabledAdmin._id.toString(), role: 'super_admin', v: 1 }, JWT_SECRET);
    const socket = makeSocket();
    attachSocketAuth(socket, null);
    await auth(socket, token);
    assert.deepStrictEqual(socket.joined, []);
    assert.ok(socket.emitted.some((e) => e.event === SOCKET_EVENTS.AUTH_FAILED));
  });

  await check('stale tokenVersion -> AUTH_FAILED', async () => {
    const token = jwt.sign({ id: user._id.toString(), role: 'civilian', v: 999 }, JWT_SECRET);
    const socket = makeSocket();
    attachSocketAuth(socket, null);
    await auth(socket, token);
    assert.deepStrictEqual(socket.joined, []);
    assert.ok(socket.emitted.some((e) => e.event === SOCKET_EVENTS.AUTH_FAILED));
  });

  await check('garbage token -> AUTH_FAILED', async () => {
    const socket = makeSocket();
    attachSocketAuth(socket, null);
    await auth(socket, 'not-a-jwt');
    assert.deepStrictEqual(socket.joined, []);
    assert.ok(socket.emitted.some((e) => e.event === SOCKET_EVENTS.AUTH_FAILED));
  });

  await mongoose.disconnect();
  await mongod.stop();

  console.log(`RESULT socketRooms: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error('SOCKET_TEST_CRASH', err);
  process.exit(1);
});