import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { authService } from './authService';
import { getLatestGpsSample, removeSyncedGpsHistory, saveGpsSample } from './gpsStorage';

function employeeIdFrom(employee) {
  return String(employee?.emp_id || employee?.employee_id || employee?.emp_code || employee?.employee_code || '').trim();
}

function employeeCodeFrom(employee) {
  return String(employee?.emp_code || employee?.employee_code || '').trim();
}

export function isGpsSyncWindow(date = new Date()) {
  const hour = date.getHours();
  return hour >= 9 && hour < 21;
}

export async function getCurrentGpsEvent(eventType, employee, customerId = null, syncIntervalMinutes = null) {
  const permission = await Location.getForegroundPermissionsAsync();
  if (!permission.granted) throw new Error('Location permission is required for GPS tracking.');
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const now = new Date().toISOString();
  return {
    employee_id: employeeIdFrom(employee),
    employee_code: employeeCodeFrom(employee),
    event_type: eventType,
    customer_id: customerId,
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy_meters: position.coords.accuracy,
    device_id: Platform.OS,
    ...(syncIntervalMinutes ? { sync_interval_minutes: syncIntervalMinutes } : {}),
    captured_at: now,
    started_at: eventType === 'visit' ? now : null,
  };
}

export async function captureAndUploadGpsEvent(eventType, employee, customerId = null, { requestId, signal, syncIntervalMinutes } = {}) {
  if (!employee || signal?.aborted) return null;
  const event = await getCurrentGpsEvent(eventType, employee, customerId, syncIntervalMinutes);
  if (signal?.aborted) return null;
  return authService.saveGpsEvent(requestId == null ? event : { ...event, request_id: requestId }, signal);
}

export async function captureAndStoreGpsSample(employee) {
  if (!employee) return null;
  if (!isGpsSyncWindow()) return null;
  const sample = await getCurrentGpsEvent('periodic', employee);
  return saveGpsSample(sample);
}

export async function syncLatestGpsSample(employee, syncIntervalMinutes) {
  if (!employee) return null;
  if (!isGpsSyncWindow()) return null;
  const employeeId = employeeIdFrom(employee);
  let sample = await getLatestGpsSample(employeeId);
  if (!sample) sample = await captureAndStoreGpsSample(employee);
  const synced = await authService.saveGpsEvent({
    ...sample,
    event_type: 'periodic',
    sync_interval_minutes: syncIntervalMinutes,
  });
  await removeSyncedGpsHistory(employeeId, sample.local_id);
  return synced;
}

export function recordGpsEvent(eventType, employee, customerId) {
  return captureAndUploadGpsEvent(eventType, employee, customerId).catch(() => null);
}

export function getEmployeeId(employee) {
  return employeeIdFrom(employee);
}
