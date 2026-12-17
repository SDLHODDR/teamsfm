import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView, { Callout, Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import AppHeader from '../components/AppHeader';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { colors, spacing } from '../theme';

const MANAGER_IDS = ['00575', '01803', '8083'];
const INDIA_REGION = { latitude: 20.5937, longitude: 78.9629, latitudeDelta: 15, longitudeDelta: 15 };

function coordinate(value) {
  const source = value?.coordinate || value;
  const latitude = Number(source?.latitude ?? source?.lat);
  const longitude = Number(source?.longitude ?? source?.lng ?? source?.lon);
  return Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null;
}

function eventCoordinate(event) {
  return coordinate(event);
}

function eventLabel(event) {
  const labels = {
    login: 'Login location',
    logout: 'Logout location',
    visit: 'Customer visit',
    scheduled: 'Scheduled location',
    periodic: 'Periodic sync location',
    on_demand: 'Current location requested by manager',
  };
  return labels[event?.event_type] || 'Latest location';
}

export default function GpsTrackingScreen() {
  const { user } = useAuth();
  const managerId = String(user?.login_id || user?.loginId || user?.emp_code || user?.employee_code || user?.emp_id || user?.employee_id || '').trim();
  const [employeeId, setEmployeeId] = useState('');
  const [overview, setOverview] = useState(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const latestEvent = overview?.latest_location || overview?.latest || overview?.location;
  const loginEvent = overview?.login_location || overview?.login;
  const latest = coordinate(latestEvent);
  const login = coordinate(loginEvent);
  const events = useMemo(() => (Array.isArray(overview?.events) ? overview.events : Array.isArray(overview?.locations) ? overview.locations : []), [overview]);
  const visits = events.filter((event) => event.event_type === 'visit');
  const path = useMemo(() => events.map(eventCoordinate).filter(Boolean), [events]);
  const region = latest || login || path[0] || INDIA_REGION;
  const canTrack = MANAGER_IDS.includes(managerId);

  async function search() {
    const id = employeeId.trim();
    if (!id) { setError('Enter an employee ID.'); return; }
    setStatus('loading'); setError(''); setOverview(null);
    try {
      setOverview(await authService.getGpsOverview(id));
      setStatus('ready');
    } catch (requestError) {
      setError(requestError.message || 'Unable to load GPS information.');
      setStatus('error');
    }
  }

  async function requestRefresh() {
    const id = employeeId.trim();
    if (!id) { setError('Enter an employee ID first.'); return; }
    setRefreshing(true); setError('');
    try {
      await authService.requestGpsRefresh(id);
      setError('Location requested. Use Search to reload after the employee opens the app and responds.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to request the latest location.');
    } finally { setRefreshing(false); }
  }

  if (!canTrack) return <View><AppHeader title="GPS Tracking" subtitle="Manager access only." /><View style={styles.state}><Text style={styles.stateTitle}>GPS Tracking is restricted</Text><Text style={styles.stateText}>Your employee ID is not configured as a GPS Tracking Manager.</Text></View></View>;

  return <View>
    <AppHeader title="GPS Tracking" subtitle="View today’s authorized employee location events." />
    <View style={styles.searchPanel}>
      <Text style={styles.label}>Employee ID</Text>
      <View style={styles.searchRow}><TextInput value={employeeId} onChangeText={setEmployeeId} placeholder="Enter employee ID" placeholderTextColor={colors.muted} keyboardType="number-pad" style={styles.input} onSubmitEditing={search} /><Pressable onPress={search} style={styles.searchButton}><Text style={styles.buttonText}>Search</Text></Pressable></View>
      <Pressable disabled={refreshing} onPress={requestRefresh} style={[styles.refreshButton, refreshing && styles.disabled]}>{refreshing ? <ActivityIndicator color={colors.blue} /> : <Text style={styles.refreshText}>Refresh Current Location</Text>}</Pressable>
      {error ? <Text style={styles.message}>{error}</Text> : null}
    </View>
    {status === 'loading' ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading today’s locations...</Text></View> : null}
    {status === 'error' ? <View style={styles.state}><Text style={styles.stateTitle}>GPS data unavailable</Text><Text style={styles.stateText}>{error}</Text></View> : null}
    {status === 'ready' ? <View style={styles.content}>
      <View style={styles.mapPanel}><MapView provider={PROVIDER_GOOGLE} style={styles.map} region={{ ...region, latitudeDelta: 0.08, longitudeDelta: 0.08 }} loadingEnabled>
        {path.length > 1 ? <Polyline coordinates={path} strokeColor={colors.blue} strokeWidth={4} /> : null}
        {events.map((event, index) => { const point = eventCoordinate(event); if (!point || event.event_code === 'L' || (latestEvent && event.id === latestEvent.id)) return null; const pinColor = event.event_code === 'P' ? '#E39A35' : '#D64545'; return <Marker key={`${event.id || event.captured_at || index}`} coordinate={point} pinColor={pinColor}><Callout><Text style={styles.callout}>{eventLabel(event)}</Text><Text>{event.captured_at || ''}</Text></Callout></Marker>; })}
        {login ? <Marker coordinate={login} pinColor={colors.green}><Callout><Text style={styles.callout}>Login location</Text><Text>{login.captured_at || ''}</Text></Callout></Marker> : null}
        {latest ? <Marker coordinate={latest} pinColor={colors.blue}><Callout><Text style={styles.callout}>Current/latest location</Text><Text>{latest.captured_at || ''}</Text></Callout></Marker> : null}
      </MapView></View>
      <View style={styles.details}><Text style={styles.title}>{overview?.employee?.name || overview?.employee?.employee_name || `Employee ${employeeId}`}</Text><Text style={styles.subtitle}>Employee ID: {overview?.employee?.employee_id || employeeId}</Text>{latest || login ? <Text style={styles.meta}>{eventLabel(overview?.latest_location || overview?.latest || overview?.location)} · {overview?.latest_location?.captured_at || overview?.latest?.captured_at || overview?.location?.captured_at || 'time unavailable'}</Text> : null}<Text style={styles.summary}>{events.length} location event{events.length === 1 ? '' : 's'} · {visits.length} visit pin{visits.length === 1 ? '' : 's'}</Text></View>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  searchPanel: { padding: spacing.md, backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md },
  label: { color: colors.ink, fontSize: 15, fontWeight: '800', marginBottom: spacing.xs },
  searchRow: { flexDirection: 'row', gap: spacing.sm },
  input: { flex: 1, minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: spacing.md, color: colors.ink, fontSize: 16 },
  searchButton: { minWidth: 92, minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blue },
  buttonText: { color: colors.white, fontSize: 15, fontWeight: '800' },
  refreshButton: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.blue, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  refreshText: { color: colors.blue, fontSize: 15, fontWeight: '800' },
  disabled: { opacity: 0.6 },
  message: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: spacing.sm },
  content: { gap: spacing.md },
  mapPanel: { height: 430, overflow: 'hidden', borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: '#DCEBF0' },
  map: { flex: 1 },
  callout: { color: colors.ink, fontSize: 14, fontWeight: '700', padding: 4 },
  details: { padding: spacing.md, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  title: { color: colors.ink, fontSize: 20, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 15, marginTop: 5 },
  meta: { color: colors.blue, fontSize: 14, fontWeight: '700', marginTop: spacing.sm },
  summary: { color: colors.muted, fontSize: 14, marginTop: spacing.sm },
  state: { padding: spacing.xl, alignItems: 'center', borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  stateTitle: { color: colors.ink, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  stateText: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: spacing.sm },
});
