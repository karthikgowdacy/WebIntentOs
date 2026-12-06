import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api.js';

const AuthContext = createContext(null);

function readStoredToken() {
  return localStorage.getItem('webintentos_token') || sessionStorage.getItem('webintentos_token');
}

function readStoredUser() {
  try {
    const saved =
      localStorage.getItem('webintentos_user') || sessionStorage.getItem('webintentos_user');
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);
  const [token, setToken] = useState(readStoredToken);
  const [loading, setLoading] = useState(Boolean(readStoredToken()));

  const clearSession = useCallback(() => {
    localStorage.removeItem('webintentos_token');
    localStorage.removeItem('webintentos_user');
    sessionStorage.removeItem('webintentos_token');
    sessionStorage.removeItem('webintentos_user');
    setToken(null);
    setUser(null);
  }, []);

  const persistSession = useCallback((nextToken, nextUser, remember = true) => {
    localStorage.removeItem('webintentos_token');
    localStorage.removeItem('webintentos_user');
    sessionStorage.removeItem('webintentos_token');
    sessionStorage.removeItem('webintentos_user');

    const store = remember ? localStorage : sessionStorage;
    store.setItem('webintentos_token', nextToken);
    store.setItem('webintentos_user', JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const refreshMe = useCallback(async () => {
    const activeToken = readStoredToken();
    if (!activeToken) {
      setLoading(false);
      return null;
    }
    try {
      const res = await api.get('/auth/me');
      const nextUser = res.data.data.user;
      setUser(nextUser);
      const store = localStorage.getItem('webintentos_token') ? localStorage : sessionStorage;
      store.setItem('webintentos_user', JSON.stringify(nextUser));
      return nextUser;
    } catch {
      clearSession();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshMe();
    const handleUnauthorized = () => clearSession();
    window.addEventListener('webintentos:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('webintentos:unauthorized', handleUnauthorized);
  }, [refreshMe, clearSession]);

  const completeGoogleLogin = async (code) => {
    const res = await api.post('/auth/google/complete', { code });
    const { token: nextToken, user: nextUser } = res.data.data;
    persistSession(nextToken, nextUser, true);
    return nextUser;
  };

  const login = async (email, password, { remember = true } = {}) => {
    const res = await api.post('/auth/login', { email, password });
    const { token: nextToken, user: nextUser } = res.data.data;
    persistSession(nextToken, nextUser, remember);
    return nextUser;
  };

  const register = async (payload) => {
    const res = await api.post('/auth/register', payload);
    const result = res.data.data;
    if (result.token && result.user) {
      persistSession(result.token, result.user, true);
      return result.user;
    }
    return result;
  };

  const logout = () => {
    clearSession();
  };

  const demoLogin = async (role) => {
    const res = await api.post('/auth/demo/login', { role });
    const { token: nextToken, user: nextUser } = res.data.data;
    persistSession(nextToken, nextUser, true);
    return nextUser;
  };

  const resetDemo = async () => {
    const res = await api.post('/auth/demo/reset');
    const result = res.data.data;
    if (result.token && result.user) persistSession(result.token, result.user, true);
    return result.summary;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        login,
        register,
        completeGoogleLogin,
        logout,
        refreshMe,
        demoLogin,
        resetDemo,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
