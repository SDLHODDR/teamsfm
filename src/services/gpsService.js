import * as Location from 'expo-location';
import { authService } from './authService';

function employeeIdFrom(employee) {
  return String(employee?.emp_id || employee?.employee_id || employee?.emp_code || employee?.employee_code || '').trim();
}

export async function getCurrentGpsEvent(eventType, employee, customerId = null) {
  const permission = await Location.getForegroundPermissionsAsync();
  if (!permission.granted) throw new Error('Location permission is required for GPS tracking.');
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const now = new Date().toISOString();
  return {
    employee_id: employeeIdFrom(employee),
    event_type: eventType,
    customer_id: customerId,
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy_meters: position.coords.accuracy,
    captured_at: now,
    started_at: eventType === 'visit' ? now : null,
  };
}

export async function captureAndUploadGpsEvent(eventType, employee, customerId = null, { requestId, signal } = {}) {
  if (!employee || signal?.aborted) return null;
  const event = await getCurrentGpsEvent(eventType, employee, customerId);
  if (signal?.aborted) return null;
  return authService.saveGpsEvent(requestId == null ? event : { ...event, request_id: requestId }, signal);
}

export function recordGpsEvent(eventType, employee, customerId) {
  return captureAndUploadGpsEvent(eventType, employee, customerId).catch(() => null);
}

export function getEmployeeId(employee) {
  return employeeIdFrom(employee);
}
