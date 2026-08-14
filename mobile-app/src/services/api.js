import { Platform } from 'react-native';
import { MOCK_ISSUES, MOCK_USER, MOCK_LEADERBOARD } from '../data/mockIssues';

// API base URL: Use your computer's local IP address when testing on a physical device with Expo Go
const LOCAL_IP = '10.55.168.59'; // From your Metro bundler logs
const API_BASE_URL = Platform.select({
  web: 'http://localhost:5000/api/v1',
  android: `http://${LOCAL_IP}:5000/api/v1`,
  default: `http://${LOCAL_IP}:5000/api/v1`,
});

let authToken = null;

export const setAuthToken = (token) => {
  authToken = token;
};

// Generic fetch wrapper with fallback to mock data
async function fetchWithFallback(endpoint, options = {}, fallbackData) {
  try {
    const headers = {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...options.headers,
    };

    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    return await res.json();
  } catch (err) {
    console.warn(`[API Client] Endpoint ${endpoint} failed (${err.message}).`);
    // Mutations must never silently fake a save — surface the error.
    if (options.method && options.method !== 'GET') {
      throw err;
    }
    return fallbackData;
  }
}

export const api = {
  // Fetch issues (with optional pincode filter)
  getIssues: async (pincode) => {
    const query = pincode ? `?pincode=${pincode}` : '';
    return fetchWithFallback(`/issues${query}`, {}, MOCK_ISSUES);
  },

  // Report new issue
  createIssue: async (issueData) => {
    return fetchWithFallback(
      '/issues',
      {
        method: 'POST',
        body: JSON.stringify(issueData),
      },
      issueData
    );
  },

  // Upvote issue
  upvoteIssue: async (issueId) => {
    if (!issueId || issueId === 'undefined') {
      console.warn('[API Client] upvoteIssue called without a valid issueId');
      return { success: false };
    }
    return fetchWithFallback(
      `/issues/${issueId}/upvote`,
      { method: 'POST' },
      { success: true }
    );
  },

  // Authenticate OTP
  verifyOtp: async (contact, name, pincode) => {
    const res = await fetchWithFallback(
      '/auth/verify-otp',
      {
        method: 'POST',
        body: JSON.stringify({ contact, name, pincode }),
      },
      { token: 'dummy_jwt_token', user: MOCK_USER }
    );
    if (res.token) {
      setAuthToken(res.token);
    }
    return res;
  },

  // Get user profile
  getProfile: async () => {
    return fetchWithFallback('/users/me', {}, MOCK_USER);
  },

  // Get district leaderboard (ranked by points)
  getLeaderboard: async (district = 'Ranchi') => {
    return fetchWithFallback(
      `/users/leaderboard?district=${encodeURIComponent(district)}`,
      {},
      MOCK_LEADERBOARD
    );
  },

  // Reverse geocode coordinates to a pincode (proxied through backend so no
  // geocoding key ever ships inside the app bundle)
  reverseGeocode: async (latitude, longitude) => {
    return fetchWithFallback(
      `/location/reverse?lat=${encodeURIComponent(latitude)}&lng=${encodeURIComponent(longitude)}`,
      {},
      null
    );
  },
};
