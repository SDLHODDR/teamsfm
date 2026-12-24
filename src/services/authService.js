import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'teamSFM.access_token';
const ACCESS_EXPIRES_AT_KEY = 'teamSFM.access_expires_at';
const REMEMBER_ME_KEY = 'teamSFM.remember_me';
const REMEMBERED_USERNAME_KEY = 'teamSFM.remembered_username';
const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || '').replace(/\/$/, '');
const API_DEBUG_LOGS = process.env.NODE_ENV !== 'production';
let unauthorizedHandler = null;

function redactApiValue(value, key = '') {
  if (/password|token|authorization|secret/i.test(key)) return '[REDACTED]';
  if (Array.isArray(value)) return value.map((item) => redactApiValue(item));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([entryKey, entryValue]) => [entryKey, redactApiValue(entryValue, entryKey)]));
  return value;
}

function parseRequestPayload(options) {
  if (!options?.body) return null;
  try { return redactApiValue(JSON.parse(options.body)); } catch { return '[NON_JSON_BODY]'; }
}

function logApiRequest(details) {
  if (API_DEBUG_LOGS) console.log('[API REQUEST]', details);
}

function logApiResponse(details) {
  if (API_DEBUG_LOGS) console.log('[API RESPONSE]', details);
}

if (API_DEBUG_LOGS) console.log('[API CONFIG]', { apiBaseUrl: API_BASE_URL || '[MISSING]' });

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) unauthorizedHandler = null;
  };
}

function ensureApiUrl() {
  if (!API_BASE_URL) {
    throw new Error('API URL is not configured. Set EXPO_PUBLIC_API_BASE_URL before signing in.');
  }
}

async function request(path, options = {}, token, suppressUnauthorized = false) {
  ensureApiUrl();
  const normalizedPath = API_BASE_URL.endsWith('/api') && path.startsWith('/api/')
    ? path.slice('/api'.length)
    : path;
  const requestUrl = `${API_BASE_URL}${normalizedPath}`;
  const method = options.method || 'GET';
  logApiRequest({ requestUrl, method, payload: parseRequestPayload(options) });

  let response;
  try {
    response = await fetch(requestUrl, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(typeof FormData !== 'undefined' && options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });
  } catch (networkError) {
    logApiResponse({ requestUrl, method, responseCode: null, response: null, error: networkError.message || String(networkError) });
    throw networkError;
  }

  const responseText = await response.text();
  let payload = responseText;
  try {
    payload = responseText ? JSON.parse(responseText) : null;
  } catch {
    logApiResponse({ requestUrl, method, responseCode: response.status, response: responseText });
    throw new Error('The API returned an invalid response.');
  }
  logApiResponse({ requestUrl, method, responseCode: response.status, response: redactApiValue(payload) });

  if (!response.ok) {
    const error = new Error(payload?.message || 'The API request failed.');
    error.status = response.status;
    error.code = payload?.error?.code || payload?.code || null;
    error.apiResponse = payload;
    if (response.status === 401 && !suppressUnauthorized) {
      await clearSession();
      unauthorizedHandler?.();
    }
    throw error;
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

async function expireSession() {
  await clearSession();
  unauthorizedHandler?.();
}

async function saveRememberedLogin(username, rememberMe) {
  await SecureStore.setItemAsync(REMEMBER_ME_KEY, String(Boolean(rememberMe)));
  if (rememberMe) await SecureStore.setItemAsync(REMEMBERED_USERNAME_KEY, username.trim());
  else await SecureStore.deleteItemAsync(REMEMBERED_USERNAME_KEY);
}

async function readValidToken() {
  const [token, expiresAt] = await Promise.all([
    SecureStore.getItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.getItemAsync(ACCESS_EXPIRES_AT_KEY),
  ]);

  if (!token || !expiresAt || Date.now() >= Number(expiresAt)) {
    await expireSession();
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
  async getSessionExpiry() {
    const expiresAt = await SecureStore.getItemAsync(ACCESS_EXPIRES_AT_KEY);
    const value = Number(expiresAt);
    return Number.isFinite(value) && value > 0 ? value : null;
  },

  async expireSession() {
    await expireSession();
  },

  async checkDatabaseHealth() {
    return request('/api/v1/health/db');
  },

  async login(username, password, rememberMe = true) {
    const data = await request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: username.trim(), password }),
    });
    await Promise.all([saveSession(data), saveRememberedLogin(username, rememberMe)]);
    return this.getEmployeeContext();
  },

  async getRememberedUsername() {
    return SecureStore.getItemAsync(REMEMBERED_USERNAME_KEY);
  },

  async requestPasswordReset(employeeCode) {
    return request('/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ employee_code: employeeCode.trim() }),
    });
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

  async getLeaderboard(scope = 'geo', period = 'yearly', periodValue) {
    const token = await readValidToken();
    if (!token) return null;
    // Leaderboard is an optional dashboard widget; do not invalidate the
    // whole session if this endpoint has a temporary auth/config mismatch.
    const selectedPeriod = periodValue ? `&period_value=${encodeURIComponent(periodValue)}` : '';
    return request('/api/v1/leaderboard?scope=' + encodeURIComponent(scope) + '&period=' + encodeURIComponent(period) + selectedPeriod, {}, token, true);
  },

  async getExpenses() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/expenses', {}, token);
  },

  async saveExpense(expense) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/expenses', {
      method: 'POST',
      body: JSON.stringify(expense),
    }, token);
  },

  async submitMonthlyExpense(monthlyExpenseId, month) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/expenses/monthly-authorization', {
      method: 'POST',
      body: JSON.stringify({ monthly_expense_id: monthlyExpenseId, month }),
    }, token);
  },

  async getPriceList() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/price-list', {}, token);
  },

  async getRoutes() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/routes', {}, token);
  },

  async saveGpsEvent(event, signal) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/gps/location-events', { method: 'POST', body: JSON.stringify(event), signal }, token, true);
  },

  async getGpsOverview(employeeId, date = null) {
    const token = await readValidToken();
    if (!token) return null;
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    return request(`/api/v1/gps/employees/${encodeURIComponent(employeeId)}/overview${query}`, {}, token);
  },

  async getGpsConfig() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/gps/config', {}, token);
  },

  async getPendingGpsRefreshRequests(signal) {
    const token = await readValidToken();
    if (!token || signal?.aborted) return null;
    return request('/api/v1/gps/location-requests', { signal }, token, true);
  },

  async requestGpsRefresh(employeeId) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/gps/location-requests', { method: 'POST', body: JSON.stringify({ employee_id: employeeId }) }, token);
  },

  async getRouteCustomers(routeId) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/routes/${encodeURIComponent(routeId)}/customers`, {}, token);
  },

  async getPobSob(month = getIstDate().slice(0, 7)) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/pob-sob?month=${encodeURIComponent(month)}`, {}, token);
  },

  async getPobSobOptions(customerId) {
    const token = await readValidToken();
    if (!token) return null;
    const query = customerId == null ? '' : `?customer_id=${encodeURIComponent(customerId)}`;
    return request(`/api/v1/pob-sob/options${query}`, {}, token);
  },

  async getPobSobOrder(orderId, source) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/pob-sob/orders/${encodeURIComponent(orderId)}?source=${encodeURIComponent(source)}`, {}, token);
  },

  async savePobSobOrder(body) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/pob-sob/orders', { method: 'POST', body: JSON.stringify(body) }, token);
  },

  async confirmPobSobOrder(orderId) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/pob-sob/orders/${encodeURIComponent(orderId)}/confirm`, { method: 'POST' }, token);
  },

  async getTourPlans(month) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/tour-plans?month=${encodeURIComponent(month)}`, {}, token);
  },

  async getTourPlanActivities() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/tour-plans/activities', {}, token);
  },

  async getTourPlanRoutes(date) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/tour-plans/routes?date=${encodeURIComponent(date)}`, {}, token);
  },

  async saveTourPlanDraft(body) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/tour-plans/draft', { method: 'POST', body: JSON.stringify(body) }, token);
  },

  async submitTourPlan(body) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/tour-plans/submit', { method: 'POST', body: JSON.stringify(body) }, token);
  },

  async getDayPlan(date) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/day-plans?date=${encodeURIComponent(date)}`, {}, token);
  },

  async getDayPlanOptions(date) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/day-plans/options?date=${encodeURIComponent(date)}`, {}, token);
  },

  async getDayPlanRouteCustomers(dayPlanId, routeId) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/day-plans/${encodeURIComponent(dayPlanId)}/routes/${encodeURIComponent(routeId)}/customers`, {}, token);
  },

  async getDayPlanUnlistedCustomers(dayPlanId) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/day-plans/${encodeURIComponent(dayPlanId)}/unlisted-customers`, {}, token);
  },

  async addDayPlanVisits(body) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/day-plans/visits', { method: 'POST', body: JSON.stringify(body) }, token);
  },

  async deleteDayPlanCustomer(dayPlanId, customerId) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/day-plans/${encodeURIComponent(dayPlanId)}/customers/${encodeURIComponent(customerId)}`, { method: 'DELETE' }, token);
  },

  async addDayPlanUnlistedCustomer(body) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/day-plans/unlisted-customers', { method: 'POST', body: JSON.stringify(body) }, token);
  },

  async getDayPlanCustomerActivity(dayPlanId, params) {
    const token = await readValidToken();
    if (!token) return null;
    const query = Object.entries(params || {})
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
      .join('&');
    return request(`/api/v1/day-plans/${encodeURIComponent(dayPlanId)}/activities?${query}`, {}, token);
  },

  async saveDayPlanCustomerActivity(body) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/day-plans/activities', { method: 'POST', body: JSON.stringify(body) }, token);
  },

  async saveDayPlanDraft(body) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/day-plans/draft', { method: 'POST', body: JSON.stringify(body) }, token);
  },

  async submitDayPlan(dayPlanId) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/day-plans/submit', { method: 'POST', body: JSON.stringify({ day_plan_id: dayPlanId }) }, token);
  },

  async getNonFieldActivityOptions() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/non-field-activities/options', {}, token);
  },

  async getNonFieldActivities() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/non-field-activities', {}, token);
  },

  async saveNonFieldActivity(body) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/non-field-activities', { method: 'POST', body: JSON.stringify(body) }, token);
  },

  async saveDayPlanOpenRequest(body) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/day-plans/open-requests', { method: 'POST', body: JSON.stringify(body) }, token);
  },

  async getDayPlanOpenRequests() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/day-plans/open-requests', {}, token);
  },

  async getLeaves(month) {
    const token = await readValidToken();
    if (!token) return null;
    const query = month ? `?month=${encodeURIComponent(month)}` : '';
    return request(`/api/v1/leaves${query}`, {}, token);
  },

  async getLeaveOptions() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/leaves/options', {}, token);
  },

  async saveLeave(body) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/leaves', { method: 'POST', body: JSON.stringify(body) }, token);
  },

  async getMonthlyReport(month) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/reports/monthly?month=${encodeURIComponent(month)}`, {}, token);
  },

  async getDailyReport(date) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/reports/daily?date=${encodeURIComponent(date)}`, {}, token);
  },

  async getAspCampaignOrders() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/asp-campaign', {}, token);
  },

  async getCampaignAccess() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/campaigns/access', {}, token);
  },

  async getAspCampaignOptions() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/asp-campaign/options', {}, token);
  },

  async getAspCampaignOrder(orderId) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/asp-campaign/orders/${encodeURIComponent(orderId)}`, {}, token);
  },

  async saveAspCampaignOrder(body) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/asp-campaign/orders', { method: 'POST', body: JSON.stringify(body) }, token);
  },

  async uploadAspCampaignInvoice(orderId, file) {
    const token = await readValidToken();
    if (!token) return null;
    const body = new FormData();
    body.append('invoice', { uri: file.uri, name: file.name || 'invoice.pdf', type: file.mimeType || 'application/pdf' });
    return request(`/api/v1/asp-campaign/orders/${encodeURIComponent(orderId)}/invoice`, { method: 'POST', body }, token);
  },

  async getOvdCampaignOrders() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/ovd-campaign', {}, token);
  },

  async getOvdCampaignOptions() {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/ovd-campaign/options', {}, token);
  },

  async getOvdCampaignOrder(orderId) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/ovd-campaign/orders/${encodeURIComponent(orderId)}`, {}, token);
  },

  async saveOvdCampaignOrder(body) {
    const token = await readValidToken();
    if (!token) return null;
    return request('/api/v1/ovd-campaign/orders', { method: 'POST', body: JSON.stringify(body) }, token);
  },

  async uploadOvdCampaignInvoice(orderId, file) {
    const token = await readValidToken();
    if (!token) return null;
    const body = new FormData();
    body.append('invoice', { uri: file.uri, name: file.name || 'invoice.pdf', type: file.mimeType || 'application/pdf' });
    return request(`/api/v1/ovd-campaign/orders/${encodeURIComponent(orderId)}/invoice`, { method: 'POST', body }, token);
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

  async getRouteCustomer(routeId, customerId) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/routes/${encodeURIComponent(routeId)}/customers/${encodeURIComponent(customerId)}`, {}, token);
  },

  async updateRouteCustomer(routeId, customerId, profile) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/routes/${encodeURIComponent(routeId)}/customers/${encodeURIComponent(customerId)}`, {
      method: 'PUT',
      body: JSON.stringify(profile),
    }, token);
  },

  async requestRouteCustomerConsentOtp(routeId, customerId) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/routes/${encodeURIComponent(routeId)}/customers/${encodeURIComponent(customerId)}/consent/otp`, {
      method: 'POST',
      body: JSON.stringify({ consent: true }),
    }, token);
  },

  async verifyRouteCustomerConsentOtp(routeId, customerId, otp) {
    const token = await readValidToken();
    if (!token) return null;
    return request(`/api/v1/routes/${encodeURIComponent(routeId)}/customers/${encodeURIComponent(customerId)}/consent/verify`, {
      method: 'POST',
      body: JSON.stringify({ otp }),
    }, token);
  },

  async restoreSession() {
    try {
      const rememberMe = await SecureStore.getItemAsync(REMEMBER_ME_KEY);
      if (rememberMe === 'false') {
        await clearSession();
        return null;
      }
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
      await SecureStore.deleteItemAsync(REMEMBER_ME_KEY);
      await SecureStore.deleteItemAsync(REMEMBERED_USERNAME_KEY);
    }
  },
};
