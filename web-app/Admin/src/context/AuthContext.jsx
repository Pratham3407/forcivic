import { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { api, AdminApiError } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  // Initialize auth state from localStorage
  useEffect(() => {
    const initAuth = async () => {
      try {
        const token = api.getToken();
        const storedUser = api.getAdmin();

        if (token && storedUser) {
          // Validate the token still works before trusting the cached session.
          // We probe /profile: it is role-agnostic and never scope-dependent, so
          // a VALID scoped admin with an empty/legacy scope (which legitimately
          // gets 404 from /issues — cross-scope hides everything) is not
          // misread as a dead session. /profile only fails when the account is
          // truly gone/disabled/tokenVersion-revoked, which IS a logout
          // condition. The live account doc also replaces the cached user so a
          // role/scope promotion takes effect without a fresh login.
          const profile = await api.getProfile();
          setUser(profile.data);
        }
      } catch (err) {
        console.error('Auth init error:', err);
        api.logout();
      } finally {
        setLoading(false);
      }
    };

    initAuth();

    // Subscribe to auth changes
    const unsubscribe = api.subscribe((isAuthenticated) => {
      if (!isAuthenticated) {
        setUser(null);
      }
    });

    api.setOnUnauthorized(() => {
      setSessionExpired(true);
      setError('Your session has expired. Please sign in again.');
      api.logout();
      setUser(null);
    });

    return unsubscribe;
  }, []);

  const login = useCallback(async (identifier, password) => {
    setError(null);
    setSessionExpired(false);
    try {
      const data = await api.adminLogin(identifier, password);
      setUser(data.admin);
      return { success: true };
    } catch (err) {
      const message = err instanceof AdminApiError ? err.message : 'Login failed. Please try again.';
      setError(message);
      return { success: false, error: message };
    }
  }, []);

  const loginWorker = useCallback(async (workerId, password) => {
    setError(null);
    setSessionExpired(false);
    try {
      const data = await api.workerLogin(workerId, password);
      setUser(data.worker);
      return { success: true };
    } catch (err) {
      const message = err instanceof AdminApiError ? err.message : 'Login failed. Please try again.';
      setError(message);
      return { success: false, error: message };
    }
  }, []);

  const logout = useCallback(() => {
    api.logout();
    setUser(null);
    setError(null);
    setSessionExpired(false);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const clearSessionExpired = useCallback(() => {
    setSessionExpired(false);
  }, []);

  const updateUser = useCallback((updatedUser) => {
    setUser(updatedUser);
    api.setAdmin(updatedUser);
  }, []);

  const value = {
    user,
    loading,
    error,
    sessionExpired,
    login,
    loginWorker,
    logout,
    clearError,
    clearSessionExpired,
    updateUser,
    isAuthenticated: !!user,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}