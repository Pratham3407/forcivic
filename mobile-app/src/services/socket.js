import { Platform } from "react-native";
import Constants from "expo-constants";
import { io } from "socket.io-client";
import { SOCKET_EVENTS } from "../shared/constants";
import { getAuthToken } from "./api";

// Same API-origin derivation as services/api.js (Expo Go host for dev, override
// for prod); the socket namespace sits under the same origin as the REST API.
const expoHost = Constants.expoConfig?.hostUri?.split(":")[0];
const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS !== "web" && expoHost
    ? `http://${expoHost}:5000/api/v1`
    : Platform.select({
        web: "http://localhost:5000/api/v1",
        android: "http://10.0.2.2:5000/api/v1",
        default: "http://127.0.0.1:5000/api/v1",
      }));
const SOCKET_BASE_URL = API_BASE_URL.replace(/\/api\/v1\/?$/, "");

// Forwards every server event (issue updates, notifications) to subscribers.
let socket = null;
const eventHandlers = new Set();

export function connectSocket() {
  if (socket && socket.connected) return socket;

  if (!socket) {
    socket = io(SOCKET_BASE_URL, { transports: ["websocket", "polling"] });

    // Authenticate with the active JWT; the server joins the socket to the
    // user:<id> room and this citizen hears only their own events.
    socket.on("connect", () => {
      socket.emit("authenticate", getAuthToken() || "");
    });
    socket.on(SOCKET_EVENTS.AUTH_OK, () => {});
    socket.on(SOCKET_EVENTS.AUTH_FAILED, () => {});

    for (const event of Object.values(SOCKET_EVENTS)) {
      if (event === SOCKET_EVENTS.AUTH_OK || event === SOCKET_EVENTS.AUTH_FAILED) {
        continue;
      }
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

export function subscribeSocket(fn) {
  eventHandlers.add(fn);
  return () => eventHandlers.delete(fn);
}

export function isSocketConnected() {
  return !!socket && socket.connected;
}