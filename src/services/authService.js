import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'teamSFM.access_token';
const ACCESS_EXPIRES_AT_KEY = 'teamSFM.access_expires_at';
const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || '').replace(/\/$/, '');

function ensureApiUrl() {
  if (!API_BASE_URL) {
    throw new Error('API URL is not configured. Set EXPO_PUBLIC_API_BASE_URL before signing in.');
  }
}

async function request(path, options = {}, token) {
  ensureApiUrl();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error('The API returned an invalid response.');
  }

  if (!response.ok) {
    throw new Error(payload?.message || 'The API request failed.');
  }

  if (!payload?.data || typeof payload.data !== 'object') {
    throw new Error('The API response is missing data.');
  }

  return payload.data;
}

function getExpiry(data) {
  if (data.expires_at) return new Date(data.expires_at).getTime();
  if (data.expires_in) return Date.now() + Number(data.expires_in) * 1000;
  return null;
}

async function saveSession(data) {
  const token = data.access_token;
  const expiresAt = getExpiry(data);
  if (!token || !expiresAt) throw new Error('The login response was incomplete.');

  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, token);
  await SecureStore.setItemAsync(ACCESS_EXPIRES_AT_KEY, String(expiresAt));
}

async function clearSession() {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.deleteItemAsync(ACCESS_EXPIRES_AT_KEY),
  ]);
}

async function readValidToken() {
  const [token, expiresAt] = await Promise.all([
    SecureStore.getItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.getItemAsync(ACCESS_EXPIRES_AT_KEY),
  ]);

  if (!token || !expiresAt || Date.now() >= Number(expiresAt)) {
    await clearSession();
    return null;
  }

  return token;
}

function getIstDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  return Object.fromEntries(parts.filter(({ type }) => type !== 'literal').map(({ type, value }) => [type, value]));
}

function getIstDate(date = new Date()) {
  const { year, month, day } = getIstDateParts(date);
  return `${year}-${month}-${day}`;
}

export const authService = {
  async login(username, password) {
    const data = await request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: username.trim(), password }),
    });
    await saveSession(data);
    return this.getEmployeeContext();
  },

  async getEmployeeContext() {
    const token = await readValidToken();
    if (!token) return null;
    try {
      const data = await request('/api/v1/auth/me', {}, token);
      return data.employee || data;
    } catch (error) {
      await clearSession();
      throw error;
    }
  },

  async getDashboard() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/dashboard', {}, token);
  },

  async getTodayTourPlan(date = new Date()) {
    const token = await readValidToken();
    if (!token) return null;

    const today = getIstDate(date);
    const month = today.slice(0, 7);
    const plan = await request(`/api/v1/tour-plans?month=${encodeURIComponent(month)}`, {}, token);
    const dayPlan = (plan?.days || []).find((day) => day.date === today) || null;

    if (!dayPlan?.route_id) {
      return { ...plan, dayPlan, route: null, customers: [] };
    }

    const routeData = await request(`/api/v1/routes/${encodeURIComponent(dayPlan.route_id)}/customers`, {}, token);
    return {
      ...plan,
      dayPlan,
      route: routeData?.route || null,
      customers: Array.isArray(routeData?.customers) ? routeData.customers : [],
    };
  },

  async restoreSession() {
    try {
      return await this.getEmployeeContext();
    } catch {
      return null;
    }
  },

  async logout() {
    const token = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
    try {
      if (token) await request('/api/v1/auth/logout', { method: 'POST' }, token);
    } finally {
      await clearSession();
    }
  },
};
