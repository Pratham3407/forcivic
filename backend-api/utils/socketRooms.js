// Socket.io room wiring (Phase 2 real-time hardening). The server never emits
// to the broadcast namespace: every event targets the rooms of the account(s)
// that should see it, derived from the issue's routing fields + the assignment.
//
// Room namespace:
//   user:<id>    — any authenticated account (direct notifications)
//   zone:<id>    — district admins + workers of that zone
//   city:<id>    — city admins of that city
//   state:<CODE> — super admins scoped to that state
//   worker:<id>  — the worker a specific issue is assigned to
//   super        — all super admins (state-wide, provisioning tier)
const jwt = require('jsonwebtoken');
const { ROLES, SOCKET_EVENTS } = require('../../shared/constants');
const { loadAccount, JWT_SECRET } = require('../middleware/authMiddleware');

const userRoom = (id) => (id ? `user:${String(id)}` : null);
const zoneRoom = (id) => (id ? `zone:${String(id)}` : null);
const cityRoom = (id) => (id ? `city:${String(id)}` : null);
const stateRoom = (code) => (code ? `state:${String(code).toUpperCase()}` : null);
const superRoom = () => 'super';

// Rooms a live account's socket joins after authenticate. Matches the scope
// model in utils/scope.js (super_admin → state, city_admin → city,
// district_admin → zone, worker → zone).
function roomsForAccount(user) {
  if (!user) return [];
  const rooms = [userRoom(user.id)].filter(Boolean);
  switch (user.role) {
    case ROLES.SUPER_ADMIN:
      rooms.push(superRoom());
      {
        const s = stateRoom(user.stateCode);
        if (s) rooms.push(s);
      }
      break;
    case ROLES.CITY_ADMIN: {
      const c = cityRoom(user.cityId);
      if (c) rooms.push(c);
      break;
    }
    case ROLES.DISTRICT_ADMIN:
    case ROLES.WARD_ADMIN:
    case ROLES.CONTRACTOR: {
      const z = zoneRoom(user.zoneId);
      if (z) rooms.push(z);
      break;
    }
    default:
      break;
  }
  return rooms;
}

// Rooms that must hear an event about `issue`: the reporter, the assigned
// worker, the responsible zone admins, the responsible city admins, and the
// super tier as the state-wide backstop.
function roomsForIssue(issue) {
  if (!issue) return [];
  const rooms = [superRoom()];
  const reporter = userRoom(issue.reportedBy && issue.reportedBy.userId);
  if (reporter) rooms.push(reporter);
  if (issue.assignedWorker && issue.assignedWorker.workerId) {
    rooms.push(`worker:${String(issue.assignedWorker.workerId)}`);
  }
  const z = zoneRoom(issue.zoneId);
  if (z) rooms.push(z);
  const c = cityRoom(issue.cityId);
  if (c) rooms.push(c);
  return rooms;
}

// Targeted emit — never io.emit (global). Payload reaches only the rooms for
// the issue's reporter/worker/scope-admins.
function emitIssueEvent(io, event, payload, issue) {
  if (!io) return;
  for (const room of roomsForIssue(issue)) {
    io.to(room).emit(event, payload);
  }
}

// Wire a socket connection: on `authenticate` verify the JWT against a LIVE
// account (exists, isActive, tokenVersion — mirrored from protect()) then join
// the account's rooms. Invalid/stale tokens are refused without killing the
// connection; the client is told via socket:auth_failed and can re-auth.
function attachSocketAuth(socket, io) {
  socket.on('authenticate', async (token) => {
    try {
      const decoded = jwt.verify(String(token || ''), JWT_SECRET);
      const account = await loadAccount(decoded.role, decoded.id);
      if (!account) throw new Error('account unavailable');
      if (account.isActive === false) throw new Error('account disabled');
      if ((decoded.v ?? 0) !== (account.tokenVersion ?? 1)) throw new Error('stale token');

      socket.user = {
        id: decoded.id,
        role: decoded.role,
        stateCode: account.stateCode || decoded.stateCode || '',
        cityId: account.cityId || null,
        zoneId: account.zoneId || null,
      };
      const rooms = roomsForAccount(socket.user);
      for (const room of rooms) socket.join(room);
      socket.emit(SOCKET_EVENTS.AUTH_OK, { role: socket.user.role, rooms });
    } catch {
      socket.emit(SOCKET_EVENTS.AUTH_FAILED, { message: 'Invalid session token' });
    }
  });
}

module.exports = {
  userRoom,
  zoneRoom,
  cityRoom,
  stateRoom,
  superRoom,
  roomsForAccount,
  roomsForIssue,
  emitIssueEvent,
  attachSocketAuth,
};