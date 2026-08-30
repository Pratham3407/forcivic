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
        const admin = api.getAdmin();

        if (token && admin) {
          // Verify token is still valid by making a test request
          // We'll just set the user from localStorage for now
          // The backend will reject invalid tokens on subsequent requests
          setUser(admin);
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

  const login = useCallback(async (email, password) => {
    setError(null);
    try {
      const data = await api.adminLogin(email, password);
      setUser(data.admin);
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