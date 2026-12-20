import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { authService, setUnauthorizedHandler } from '../services/authService';
import { requestForegroundLocationPermission } from '../services/permissionService';
import { captureAndStoreGpsSample, captureAndUploadGpsEvent, syncLatestGpsSample } from '../services/gpsService';

const AuthContext = createContext(null);
const SPLASH_MINIMUM_MS = 1800;
const GPS_REQUEST_POLL_INTERVAL_MS = 5 * 60 * 1000;
const GPS_LOCAL_CAPTURE_INTERVAL_MS = 5 * 60 * 1000;
const GPS_DEFAULT_INTERVAL_MINUTES = 30;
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
    let active = true;
    let expiryTimer;
    authService.getSessionExpiry().then((expiresAt) => {
      if (!active || !expiresAt) return;
      const delay = Math.max(0, expiresAt - Date.now());
      expiryTimer = setTimeout(() => {
        void authService.expireSession().finally(() => {
          if (active) {
            setUser(null);
            setStatus('unauthenticated');
            setError(null);
          }
        });
      }, delay);
    });
    return () => {
      active = false;
      if (expiryTimer) clearTimeout(expiryTimer);
    };
  }, [status, user]);

  useEffect(() => {
    if (status !== 'authenticated' || !user) return undefined;
    let pending;
    let active = true;
    let syncIntervalMinutes = GPS_DEFAULT_INTERVAL_MINUTES;
    const syncOnDemandRequest = async () => {
      if (pending || signingOut.current || AppState.currentState !== 'active') return;
      const controller = new AbortController();
      pending = controller;
      try {
        const response = await authService.getPendingGpsRefreshRequests(controller.signal);
        const requestId = response?.requests?.[0]?.request_id;
        if (requestId && !signingOut.current && AppState.currentState === 'active') {
          await captureAndUploadGpsEvent('on_demand', user, null, { requestId, signal: controller.signal, syncIntervalMinutes });
        }
      } catch {
        // On-demand requests are retried on the next five-minute poll.
      } finally {
        pending = undefined;
      }
    };
    const captureLocalSample = () => {
      if (AppState.currentState === 'active' && !signingOut.current) void captureAndStoreGpsSample(user).catch(() => {});
    };
    const syncPeriodicSample = () => {
      if (AppState.currentState === 'active' && !signingOut.current) void syncLatestGpsSample(user, syncIntervalMinutes).catch(() => {});
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncOnDemandRequest();
      else pending?.abort();
    });
    const requestTimer = setInterval(syncOnDemandRequest, GPS_REQUEST_POLL_INTERVAL_MS);
    const localTimer = setInterval(captureLocalSample, GPS_LOCAL_CAPTURE_INTERVAL_MS);
    let periodicTimer;
    authService.getGpsConfig().then((config) => {
      if (!active) return;
      const value = Number(config?.sync_interval_minutes);
      if (Number.isFinite(value) && value > 0) syncIntervalMinutes = value;
      periodicTimer = setInterval(syncPeriodicSample, syncIntervalMinutes * 60 * 1000);
    }).catch(() => {
      periodicTimer = setInterval(syncPeriodicSample, GPS_DEFAULT_INTERVAL_MINUTES * 60 * 1000);
    });
    void syncOnDemandRequest();
    return () => {
      active = false;
      subscription.remove();
      clearInterval(requestTimer);
      clearInterval(localTimer);
      if (periodicTimer) clearInterval(periodicTimer);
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
