import { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { api, AdminApiError } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Initialize auth state from localStorage
  useEffect(() => {
    const initAuth = async () => {
      try {
        const token = api.getToken();
        const storedUser = api.getAdmin();

        if (token && storedUser) {
          // Validate the token still works before trusting the cached session.
          // The scoped issue feed is the lightest role-agnostic read and will
          // 401 (or 404 the scope) once the token is invalid/disabled.
          const issues = await api.getIssues({ limit: 1 });
          if (issues && !issues.error) {
            setUser(storedUser);
          } else {
            api.logout();
          }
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

    return unsubscribe;
  }, []);

  const login = useCallback(async (identifier, password) => {
    setError(null);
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
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const value = {
    user,
    loading,
    error,
    login,
    loginWorker,
    logout,
    clearError,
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