import { Platform } from "react-native";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Expo Go exposes the Metro host used by the phone, so the API follows the
// same reachable machine automatically. EXPO_PUBLIC_API_URL still overrides
// this for production builds or a backend hosted somewhere else.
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

// Scheme present on image URLs that must be passed through untouched.
const INLINE_SCHEMES = /^(data:|blob:|file:|content:)/;

// Loopback + private network hosts. Local-mode uploads store absolute URLs built
// from the server's view of the request host (req.get('host')), which may not be
// reachable from the device at render time. These are rebased onto the same
// origin the API already works on (see resolveMediaUrl below).
const NON_PUBLIC_HOST =
  /^(localhost|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2})$/;

// Builds the API origin once (e.g. "http://192.168.29.127:5000").
const API_ORIGIN = (() => {
  try {
    return new URL(API_BASE_URL).origin;
  } catch {
    return null;
  }
})();

// Media URLs are often stored as absolute backend paths (local uploads) whose
// host may be unreachable from the device/emulator, while absolute public URLs
// (e.g. Cloudinary, Unsplash seed data) are fine as-is. Returns a URL that the
// running app can actually load: root-relative and non-public-host URLs are
// rebased onto API_ORIGIN; everything else passes through unchanged.
export function resolveMediaUrl(url) {
  if (!url || typeof url !== "string") return url;
  if (INLINE_SCHEMES.test(url)) return url;
  if (url.startsWith("/")) return API_ORIGIN ? `${API_ORIGIN}${url}` : url;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (
    NON_PUBLIC_HOST.test(parsed.hostname) &&
    parsed.protocol !== "https:" &&
    API_ORIGIN
  ) {
    return `${API_ORIGIN}${parsed.pathname}${parsed.search}`;
  }
  return url;
}

let authToken = null;
let onUnauthorized = null;
let networkDown = false;
const networkListeners = new Set();
let sessionNs = "anon";
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX_BYTES = 512 * 1024;

export const setAuthToken = (token) => {
  authToken = token || null;
  sessionNs = authToken ? `u${authToken.slice(-10)}` : "anon";
};

// Registered by App.js so any 401 can force a clean session reset + login
// (token expired/revoked). Called at most once per auth-token life.
export const setOnUnauthorized = (fn) => {
  onUnauthorized = fn;
};

export const subscribeNetworkStatus = (fn) => {
  networkListeners.add(fn);
  return () => networkListeners.delete(fn);
};

const setNetworkDown = (down) => {
  if (networkDown === down) return;
  networkDown = down;
  networkListeners.forEach((fn) => {
    try {
      fn(down);
    } catch {}
  });
};

const cacheKey = (endpoint) => `forlok.cache.${sessionNs}.${endpoint}`;

async function writeCache(endpoint, data) {
  try {
    const raw = JSON.stringify(data);
    if (!raw || raw.length > CACHE_MAX_BYTES) return;
    await AsyncStorage.setItem(
      cacheKey(endpoint),
      JSON.stringify({ t: Date.now(), d: data }),
    );
  } catch {}
}

async function readCache(endpoint) {
  try {
    const raw = await AsyncStorage.getItem(cacheKey(endpoint));
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry || entry.d === undefined) return null;
    if (Date.now() - (entry.t || 0) > CACHE_TTL_MS) return null;
    return entry.d;
  } catch {
    return null;
  }
}

export async function clearApiCache() {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const cacheKeys = keys.filter((k) => k.startsWith("forlok.cache."));
    if (cacheKeys.length) await AsyncStorage.multiRemove(cacheKeys);
  } catch {}
}

export const getAuthToken = () => authToken;

async function request(endpoint, { method = "GET", body, form, timeoutMs = 10000 } = {}) {
  const headers = {};
  if (authToken && authToken !== "dev-token") {
    headers.Authorization = `Bearer ${authToken}`;
  }
  if (body !== undefined && !form) headers["Content-Type"] = "application/json";
  const isCacheableGet = method === "GET" && body === undefined && !form;

  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeout = setTimeout(() => controller?.abort(), timeoutMs);
  let res;
  let networkError = null;
  try {
    res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method,
      headers,
      body: form || (body !== undefined ? JSON.stringify(body) : undefined),
      signal: controller?.signal,
    });
  } catch (err) {
    networkError = err;
  } finally {
    clearTimeout(timeout);
  }

  if (networkError) {
    setNetworkDown(true);
    if (isCacheableGet) {
      const cached = await readCache(endpoint);
      if (cached !== null && cached !== undefined) {
        return { ...cached, _fromCache: true };
      }
    }
    const err = new Error("Cannot reach the server.");
    err.status = 0;
    err.code = "NETWORK_ERROR";
    err.network = true;
    throw err;
  }

  let json = null;
  try {
    json = await res.json();
  } catch {
    // non-JSON error body — json stays null
  }

  if (res.status === 401 && authToken && authToken !== "dev-token") {
    const notify = onUnauthorized;
    onUnauthorized = null;
    if (notify) notify();
  }

  if (!res.ok) {
    const err = new Error(json?.error?.message || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = json?.error?.code || "HTTP_ERROR";
    if (json?.error?.retryAfter) err.retryAfter = json.error.retryAfter;
    if (json?.error?.attemptsLeft !== undefined)
      err.attemptsLeft = json.error.attemptsLeft;
    throw err;
  }

  setNetworkDown(false);
  if (isCacheableGet && json !== null) await writeCache(endpoint, json);
  return json;
}

export const api = {
  // ---- Issues (GETs are public; hasUpvoted is derived server-side from JWT) ----
  getIssues: async (pincode) => {
    const params = new URLSearchParams();
    if (pincode) params.set("pincode", pincode);
    const qs = params.toString();
    const payload = await request(`/issues${qs ? `?${qs}` : ""}`);
    if (payload && Array.isArray(payload.data) && payload.pagination) return payload.data;
    return payload;
  },

  getIssue: async (id) => request(`/issues/${encodeURIComponent(id)}`),

  createIssue: async (issueData) =>
    request("/issues", { method: "POST", body: issueData }),

  upvoteIssue: async (issueId, { asDuplicate = false } = {}) => {
    if (!issueId || issueId === "undefined") throw new Error("Invalid issue id");
    return request(`/issues/${encodeURIComponent(issueId)}/upvote`, {
      method: "POST",
      body: { asDuplicate },
    });
  },

  updateIssueStatus: async (issueId, status, note) => {
    if (!issueId || issueId === "undefined") throw new Error("Invalid issue id");
    return request(`/issues/${encodeURIComponent(issueId)}/status`, {
      method: "PATCH",
      body: { status, note },
    });
  },

  // ---- Social (identity always from the JWT — never client-supplied) ----
  getComments: async (issueId) => {
    if (!issueId || issueId === "undefined") return [];
    return request(`/issues/${encodeURIComponent(issueId)}/comments`);
  },

  addComment: async (issueId, { text }) => {
    if (!issueId || issueId === "undefined") throw new Error("Invalid issue id");
    return request(`/issues/${encodeURIComponent(issueId)}/comments`, {
      method: "POST",
      body: { text },
    });
  },

  flagIssue: async (issueId, { reason, note = "" }) => {
    if (!issueId || issueId === "undefined") throw new Error("Invalid issue id");
    return request(`/issues/${encodeURIComponent(issueId)}/flag`, {
      method: "POST",
      body: { reason, note },
    });
  },

  // ---- Auth (real phone-OTP flow) ----
  requestOtp: async (contact, mode) =>
    request("/auth/request-otp", { method: "POST", body: { contact, mode } }),

  verifyOtp: async (
    contact,
    otp,
    { name, pincode, district, state, city, latitude, longitude } = {},
  ) =>
    request("/auth/verify-otp", {
      method: "POST",
      body: { contact, otp, name, pincode, district, state, city, latitude, longitude },
    }),

  // ---- Profile ----
  getProfile: async () => request("/users/me"),
  updateProfile: async (patch) => request("/users/me", { method: "PATCH", body: patch }),
  getLeaderboard: async (district = "Ranchi") =>
    request(`/users/leaderboard?district=${encodeURIComponent(district)}`),

  // ---- Notifications ----
  getNotifications: async ({ unreadOnly = false } = {}) =>
    request(`/notifications${unreadOnly ? "?unreadOnly=true" : ""}`),
  markNotificationRead: async (id) =>
    request(`/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" }),
  markAllNotificationsRead: async () =>
    request("/notifications/read-all", { method: "PATCH" }),

  // ---- AI Category Suggestion (vision model recommendation) ----
  suggestCategory: async ({ mediaUrl, description } = {}) => {
    if (!mediaUrl) throw new Error("mediaUrl is required");
    return request("/ai/suggest-category", {
      method: "POST",
      body: { mediaUrl, description },
      timeoutMs: 25000,
    });
  },

  // ---- Media (multipart evidence upload) ----
  // files: array of { uri, name, type } — RN FormData file objects
  uploadMedia: async (files) => {
    if (!files || files.length === 0) throw new Error("No files to upload");
    const form = new FormData();
    for (const f of files) {
      form.append("files", {
        uri: f.uri,
        name: f.name || "evidence.jpg",
        type: f.type || "image/jpeg",
      });
    }
    return request("/media", { method: "POST", form });
  },

  // ---- Location (proxied so no geocoding key ships in the app) ----
  reverseGeocode: async (latitude, longitude) =>
    request(
      `/location/reverse?lat=${encodeURIComponent(latitude)}&lng=${encodeURIComponent(longitude)}`,
    ),

  // Forward geocoding (Nominatim via the backend proxy). Query is a free-text
  // Indian address or 6-digit pincode; resolves to coordinates + labels.
  geocodeAddress: async (query) => {
    const q = String(query || "").trim();
    if (q.length < 3) {
      const err = new Error("Enter at least 3 characters.");
      err.code = "GEOCODE_TOO_SHORT";
      throw err;
    }
    return request(`/location/search?q=${encodeURIComponent(q)}`);
  },

  // India Post pincode resolution: { pincode, state, city, district } or an
  // error (400 invalid format, 404 PINCODE_NOT_FOUND, 502 service down).
  lookupPincode: async (code) => request(`/location/pincode/${encodeURIComponent(code)}`),

  // ---- State/City dataset (served from the backend's cached India dataset) ----
  getStates: async () => {
    const res = await request("/location/states");
    return (res && res.states) || [];
  },
  getCities: async (state) => {
    const res = await request(`/location/cities?state=${encodeURIComponent(state)}`);
    return (res && res.cities) || [];
  },
};
