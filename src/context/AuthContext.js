import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { authService, setUnauthorizedHandler } from '../services/authService';
import { requestForegroundLocationPermission } from '../services/permissionService';
import { captureAndUploadGpsEvent } from '../services/gpsService';

const AuthContext = createContext(null);
const SPLASH_MINIMUM_MS = 1800;
const GPS_REFRESH_INTERVAL_MS = 15000;
const LOGOUT_GPS_TIMEOUT_MS = 5000;

export function AuthProvider({ children }) {
  const [status, setStatus] = useState('restoring');
  const [user, setUser] = useState(null);
  const [error, setError] = useState(null);
  const signingOut = useRef(false);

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

  useEffect(() => {
    if (status !== 'authenticated' || !user) return undefined;
    let pending;
    const sync = async () => {
      if (pending || signingOut.current || AppState.currentState !== 'active') return;
      const controller = new AbortController();
      pending = controller;
      try {
        const response = await authService.getPendingGpsRefreshRequests(controller.signal);
        const requestId = response?.requests?.[0]?.request_id;
        if (requestId && !signingOut.current && AppState.currentState === 'active') {
          await captureAndUploadGpsEvent('manual_refresh', user, null, {
            requestId,
            signal: controller.signal,
          });
        }
      } catch {
        // Pending requests can be retried during the next foreground poll.
      } finally {
        pending = undefined;
      }
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sync();
      else pending?.abort();
    });
    const timer = setInterval(sync, GPS_REFRESH_INTERVAL_MS);
    void sync();
    return () => {
      subscription.remove();
      clearInterval(timer);
      pending?.abort();
    };
  }, [status, user]);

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
        requestForegroundLocationPermission().then(() => captureAndUploadGpsEvent('login', authenticatedUser)).catch(() => {});
        return authenticatedUser;
      } catch (signInError) {
        setStatus('unauthenticated');
        setError(signInError);
        throw signInError;
      }
    },
    async signOut() {
      if (signingOut.current) return;
      signingOut.current = true;
      const controller = new AbortController();
      let timer;
      try {
        await Promise.race([
          captureAndUploadGpsEvent('logout', user, null, { signal: controller.signal }).catch(() => null),
          new Promise((resolve) => {
            timer = setTimeout(resolve, LOGOUT_GPS_TIMEOUT_MS);
          }),
        ]);
      } finally {
        clearTimeout(timer);
        controller.abort();
        try {
          await authService.logout();
        } finally {
          setUser(null);
          setStatus('unauthenticated');
          signingOut.current = false;
        }
      }
    },
  }), [error, status, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
