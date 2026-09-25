// Admin Portal socket client (Phase 2 real-time). Connects to the backend's
// socket.io namespace, authenticates with the admin JWT, and joins the scope
// rooms the server derives from the account (user:<id> + super / state / city /
// zone). The backend only ever emits to rooms — never broadcasts — so an admin
// sees exactly the events for their scope, and nothing else.
import { io } from 'socket.io-client';
import { SOCKET_EVENTS } from '../shared/constants';
import { api } from './api';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
export const SOCKET_BASE_URL = API_BASE_URL.replace(/\/api\/v1\/?$/, '');

const ISSUE_EVENTS = [
  SOCKET_EVENTS.ISSUE_CREATED,
  SOCKET_EVENTS.ISSUE_UPDATED,
  SOCKET_EVENTS.ISSUE_UPVOTED,
  SOCKET_EVENTS.ISSUE_ESCALATED,
  SOCKET_EVENTS.SLA_BREACHED,
];

let socket = null;
let authHandlers = new Set();
let eventHandlers = new Set();

export function connectSocket() {
  if (socket && socket.connected) return socket;

  if (!socket) {
    socket = io(SOCKET_BASE_URL, { transports: ['websocket', 'polling'] });

    socket.on('connect', () => {
      socket.emit('authenticate', api.getToken());
    });

    socket.on(SOCKET_EVENTS.AUTH_OK, ({ role, rooms }) => {
      authHandlers.forEach((fn) => fn({ ok: true, role, rooms }));
    });

    socket.on(SOCKET_EVENTS.AUTH_FAILED, ({ message }) => {
      authHandlers.forEach((fn) => fn({ ok: false, message }));
    });

    for (const event of ISSUE_EVENTS) {
      socket.on(event, (payload) => {
        eventHandlers.forEach((fn) => fn(event, payload));
      });
    }
  }

  socket.connect();
  return socket;
}

export function disconnectSocket() {
  if (!socket) return;
  socket.disconnect();
}

export function isSocketConnected() {
  return !!socket && socket.connected;
}

export function subscribeEvents(fn) {
  eventHandlers.add(fn);
  return () => eventHandlers.delete(fn);
}

export function subscribeAuth(fn) {
  authHandlers.add(fn);
  return () => authHandlers.delete(fn);
}