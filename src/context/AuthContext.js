import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { authService, setUnauthorizedHandler } from '../services/authService';

const AuthContext = createContext(null);
const SPLASH_MINIMUM_MS = 1800;

export function AuthProvider({ children }) {
  const [status, setStatus] = useState('restoring');
  const [user, setUser] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    const startedAt = Date.now();
    authService.restoreSession().then((restoredUser) => {
      const remaining = Math.max(0, SPLASH_MINIMUM_MS - (Date.now() - startedAt));
      setTimeout(() => {
        if (!active) return;
        setUser(restoredUser);
        setStatus(restoredUser ? 'authenticated' : 'unauthenticated');
      }, remaining);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => setUnauthorizedHandler(() => {
    setUser(null);
    setStatus('unauthenticated');
    setError(null);
  }), []);

  const value = useMemo(() => ({
    status,
    user,
    employeeContext: user,
    error,
    async signIn(username, password, rememberMe) {
      setStatus('signing-in');
      setError(null);
      try {
        const authenticatedUser = await authService.login(username, password, rememberMe);
        setUser(authenticatedUser);
        setStatus('authenticated');
        return authenticatedUser;
      } catch (signInError) {
        setStatus('unauthenticated');
        setError(signInError);
        throw signInError;
      }
    },
    async signOut() {
      await authService.logout();
      setUser(null);
      setStatus('unauthenticated');
    },
  }), [error, status, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
