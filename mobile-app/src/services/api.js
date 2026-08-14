import { Platform } from 'react-native';
import { MOCK_ISSUES, MOCK_USER } from '../data/mockIssues';

// API base URL: localhost for Web/iOS emulator, 10.0.2.2 for Android emulator
const API_BASE_URL = Platform.select({
  web: 'http://localhost:5000/api/v1',
  android: 'http://10.0.2.2:5000/api/v1',
  default: 'http://localhost:5000/api/v1',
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
    console.warn(`[API Client] Endpoint ${endpoint} failed (${err.message}). Using local state fallback.`);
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
};
