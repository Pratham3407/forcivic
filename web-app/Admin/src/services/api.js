/**
 * Admin Portal API Service
 * Connects to the ForLok backend API with JWT authentication
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

class AdminApiError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

class AdminApiService {
  constructor() {
    this.token = null;
    this.admin = null;
    this.listeners = new Set();
  }

  // Token management
  setToken(token) {
    this.token = token;
    if (token) {
      localStorage.setItem('admin_token', token);
    } else {
      localStorage.removeItem('admin_token');
    }
    this.notifyListeners();
  }

  getToken() {
    if (!this.token) {
      this.token = localStorage.getItem('admin_token');
    }
    return this.token;
  }

  setAdmin(admin) {
    this.admin = admin;
    if (admin) {
      localStorage.setItem('admin_data', JSON.stringify(admin));
    } else {
      localStorage.removeItem('admin_data');
    }
  }

  getAdmin() {
    if (!this.admin) {
      const stored = localStorage.getItem('admin_data');
      if (stored) {
        try {
          this.admin = JSON.parse(stored);
        } catch {
          this.admin = null;
        }
      }
    }
    return this.admin;
  }

  isAuthenticated() {
    return !!this.getToken();
  }

  // Subscribe to auth changes
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notifyListeners() {
    this.listeners.forEach(listener => listener(this.isAuthenticated()));
  }

  // Request helper
  async request(endpoint, options = {}) {
    const token = this.getToken();
    const url = `${API_BASE_URL}${endpoint}`;

    const config = {
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
        ...options.headers,
      },
      ...options,
    };

    if (options.body && typeof options.body === 'object') {
      config.body = JSON.stringify(options.body);
    }

    try {
      const response = await fetch(url, config);
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new AdminApiError(
          data.message || data.error?.message || `Request failed with status ${response.status}`,
          response.status,
          data.error?.code || 'API_ERROR',
          data
        );
      }

      return data;
    } catch (error) {
      if (error instanceof AdminApiError) throw error;
      throw new AdminApiError(
        error.message || 'Network error',
        0,
        'NETWORK_ERROR',
        { originalError: error }
      );
    }
  }

  // Authentication. Admin identifier may be an email or an adminId
  // (legacy district-admin accounts) — the backend accepts either.
  async adminLogin(identifier, password) {
    const isEmail = String(identifier).includes('@');
    const data = await this.request('/auth/admin-login', {
      method: 'POST',
      body: isEmail
        ? { email: identifier, password }
        : { adminId: identifier, password },
    });

    this.setToken(data.token);
    this.setAdmin(data.admin);
    return data;
  }

  async workerLogin(workerId, password) {
    const data = await this.request('/auth/worker-login', {
      method: 'POST',
      body: { workerId, password },
    });

    this.setToken(data.token);
    this.setAdmin(data.worker);
    return data;
  }

  logout() {
    this.setToken(null);
    this.setAdmin(null);
  }

  // Issues
  async getIssues(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.append(key, value);
      }
    });
    const queryString = query.toString();
    return this.request(`/issues${queryString ? `?${queryString}` : ''}`);
  }

  async getIssueById(id) {
    return this.request(`/issues/${encodeURIComponent(id)}`);
  }

  async updateIssueStatus(id, status, note) {
    return this.request(`/issues/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status, note },
    });
  }

  async assignWorkerToIssue(id, workerData) {
    return this.request(`/issues/${encodeURIComponent(id)}/assign`, {
      method: 'PATCH',
      body: workerData,
    });
  }

  async getIssueStats() {
    return this.request('/issues/stats');
  }

  // Workers
  async getWorkers(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.append(key, value);
      }
    });
    const queryString = query.toString();
    return this.request(`/workers${queryString ? `?${queryString}` : ''}`);
  }

  async getWorkerById(id) {
    return this.request(`/workers/${id}`);
  }

  async createWorker(workerData) {
    return this.request('/workers', {
      method: 'POST',
      body: workerData,
    });
  }

  async updateWorker(id, workerData) {
    return this.request(`/workers/${id}`, {
      method: 'PATCH',
      body: workerData,
    });
  }

  async deleteWorker(id) {
    return this.request(`/workers/${id}`, {
      method: 'DELETE',
    });
  }

  async getWorkerStats() {
    return this.request('/workers/stats');
  }

  // Admins
  async getAdmins(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.append(key, value);
      }
    });
    const queryString = query.toString();
    return this.request(`/admins${queryString ? `?${queryString}` : ''}`);
  }

  async getAdminById(id) {
    return this.request(`/admins/${id}`);
  }

  async createAdmin(adminData) {
    return this.request('/admins', {
      method: 'POST',
      body: adminData,
    });
  }

  async updateAdmin(id, adminData) {
    return this.request(`/admins/${id}`, {
      method: 'PATCH',
      body: adminData,
    });
  }

  async deleteAdmin(id) {
    return this.request(`/admins/${id}`, {
      method: 'DELETE',
    });
  }

  // Departments
  async getDepartments() {
    return this.request('/departments');
  }

  async getDepartmentById(id) {
    return this.request(`/departments/${id}`);
  }

  // Analytics
  async getDashboardAnalytics() {
    return this.request('/analytics/dashboard');
  }

  async getIssueTrends(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.append(key, value);
      }
    });
    const queryString = query.toString();
    return this.request(`/analytics/issues/trends${queryString ? `?${queryString}` : ''}`);
  }

  async getDepartmentPerformance() {
    return this.request('/analytics/departments/performance');
  }

  async getWorkerPerformance() {
    return this.request('/analytics/workers/performance');
  }

  async getSlaMetrics(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.append(key, value);
      }
    });
    const queryString = query.toString();
    return this.request(`/analytics/sla${queryString ? `?${queryString}` : ''}`);
  }

  // Notifications
  async getNotifications(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.append(key, value);
      }
    });
    const queryString = query.toString();
    return this.request(`/notifications${queryString ? `?${queryString}` : ''}`);
  }

  async markNotificationRead(id) {
    return this.request(`/notifications/${id}/read`, {
      method: 'PATCH',
    });
  }

  async markAllNotificationsRead() {
    return this.request('/notifications/read-all', {
      method: 'PATCH',
    });
  }

  // Users (Civilians)
  async getUsers(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.append(key, value);
      }
    });
    const queryString = query.toString();
    return this.request(`/users${queryString ? `?${queryString}` : ''}`);
  }

  async getUserById(id) {
    return this.request(`/users/${id}`);
  }

  async getLeaderboard(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.append(key, value);
      }
    });
    const queryString = query.toString();
    return this.request(`/users/leaderboard${queryString ? `?${queryString}` : ''}`);
  }

  // Location
  async getStates() {
    return this.request('/location/states');
  }

  async getCities(state) {
    return this.request(`/location/cities?state=${encodeURIComponent(state)}`);
  }

  // Profile Management
  async getProfile() {
    return this.request('/profile');
  }

  async updateProfile(data) {
    return this.request('/profile', {
      method: 'PUT',
      body: data,
    });
  }

  async getPendingProfileRequests() {
    return this.request('/profile/requests');
  }

  async reviewProfileRequest(id, action) {
    return this.request(`/profile/requests/${id}`, {
      method: 'PUT',
      body: { action },
    });
  }

  // Health check
  async healthCheck() {
    const baseUrl = API_BASE_URL.replace('/api/v1', '');
    const response = await fetch(`${baseUrl}/health`);
    return response.json();
  }
}

// Export singleton instance
export const api = new AdminApiService();

// Export error class for handling
export { AdminApiError };