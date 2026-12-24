import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView, { Callout, Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import AppHeader from '../components/AppHeader';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { colors, spacing } from '../theme';

const MANAGER_IDS = ['00575'];
const INDIA_REGION = { latitude: 20.5937, longitude: 78.9629, latitudeDelta: 15, longitudeDelta: 15 };

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dateLabel(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function monthLabel(date) {
  return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

function calendarDays(date) {
  const firstDay = new Date(date.getFullYear(), date.getMonth(), 1).getDay();
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return Array.from({ length: firstDay + daysInMonth }, (_, index) => {
    const day = index - firstDay + 1;
    return day > 0 ? dateKey(new Date(date.getFullYear(), date.getMonth(), day)) : null;
  });
}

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
  const [trackingDate, setTrackingDate] = useState(dateKey(new Date()));
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [pickerMonth, setPickerMonth] = useState(() => new Date());
  const mapRef = useRef(null);

  const latestEvent = overview?.latest_location || overview?.latest || overview?.location;
  const loginEvent = overview?.login_location || overview?.login;
  const latest = coordinate(latestEvent);
  const login = coordinate(loginEvent);
  const events = useMemo(() => (Array.isArray(overview?.events) ? overview.events : Array.isArray(overview?.locations) ? overview.locations : []), [overview]);
  const visits = events.filter((event) => event.event_type === 'visit');
  const path = useMemo(() => events.map(eventCoordinate).filter(Boolean), [events]);
  const region = latest || login || path[0] || INDIA_REGION;
  const mapPoints = useMemo(() => [login, latest, ...path].filter(Boolean), [login, latest, path]);
  const dateOptions = useMemo(() => calendarDays(pickerMonth), [pickerMonth]);
  const canTrack = MANAGER_IDS.includes(managerId);

  useEffect(() => {
    if (status !== 'ready' || mapPoints.length < 2) return undefined;
    const timer = setTimeout(() => mapRef.current?.fitToCoordinates(mapPoints, { edgePadding: { top: 48, right: 48, bottom: 48, left: 48 }, animated: true }), 250);
    return () => clearTimeout(timer);
  }, [status, mapPoints]);

  async function search(targetDate = trackingDate) {
    const id = employeeId.trim();
    if (!id) { setError('Enter an employee ID.'); return; }
    const date = typeof targetDate === 'string' ? targetDate : trackingDate;
    setStatus('loading'); setError(''); setOverview(null);
    try {
      setOverview(await authService.getGpsOverview(id, date));
      setStatus('ready');
    } catch (requestError) {
      setError(requestError.message || 'Unable to load GPS information.');
      setStatus('error');
    }
  }

  function selectDate(value) {
    if (!value) return;
    setTrackingDate(value);
    setDatePickerOpen(false);
    if (employeeId.trim()) void search(value);
  }

  function openDatePicker() {
    const selected = new Date(`${trackingDate}T00:00:00`);
    setPickerMonth(new Date(selected.getFullYear(), selected.getMonth(), 1));
    setDatePickerOpen(true);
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
      <Text style={styles.label}>Date</Text>
      <Pressable accessibilityLabel="Select GPS tracking date" onPress={openDatePicker} style={styles.dateButton}><Text style={styles.dateButtonText}>{dateLabel(trackingDate)}</Text><Text style={styles.dateChevron}>›</Text></Pressable>
      <Pressable disabled={refreshing} onPress={requestRefresh} style={[styles.refreshButton, refreshing && styles.disabled]}>{refreshing ? <ActivityIndicator color={colors.blue} /> : <Text style={styles.refreshText}>Refresh Current Location</Text>}</Pressable>
      {error ? <Text style={styles.message}>{error}</Text> : null}
    </View>
    {status === 'loading' ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading today’s locations...</Text></View> : null}
    {status === 'error' ? <View style={styles.state}><Text style={styles.stateTitle}>GPS data unavailable</Text><Text style={styles.stateText}>{error}</Text></View> : null}
    {status === 'ready' ? <View style={styles.content}>
      <View style={styles.mapPanel}><MapView ref={mapRef} provider={PROVIDER_GOOGLE} style={styles.map} initialRegion={{ ...region, latitudeDelta: 0.08, longitudeDelta: 0.08 }} loadingEnabled onMapReady={() => mapPoints.length > 1 && mapRef.current?.fitToCoordinates(mapPoints, { edgePadding: { top: 48, right: 48, bottom: 48, left: 48 }, animated: false })}>
        {path.length > 1 ? <Polyline coordinates={path} strokeColor={colors.blue} strokeWidth={4} /> : null}
        {events.map((event, index) => { const point = eventCoordinate(event); if (!point || (latestEvent && event.id === latestEvent.id)) return null; const pinColor = event.event_code === 'L' ? colors.green : event.event_code === 'P' ? '#E39A35' : '#D64545'; return <Marker key={`${event.id || event.captured_at || index}`} coordinate={point} pinColor={pinColor}><Callout><Text style={styles.callout}>{eventLabel(event)}</Text><Text>{event.captured_at || ''}</Text></Callout></Marker>; })}
        {latest ? <Marker coordinate={latest} pinColor={colors.blue}><Callout><Text style={styles.callout}>Current/latest location</Text><Text>{latest.captured_at || ''}</Text></Callout></Marker> : null}
      </MapView></View>
      <View style={styles.details}><Text style={styles.title}>{overview?.employee?.name || overview?.employee?.employee_name || `Employee ${employeeId}`}</Text><Text style={styles.subtitle}>Employee ID: {overview?.employee?.employee_id || employeeId}</Text>{latest || login ? <Text style={styles.meta}>{eventLabel(overview?.latest_location || overview?.latest || overview?.location)} · {overview?.latest_location?.captured_at || overview?.latest?.captured_at || overview?.location?.captured_at || 'time unavailable'}</Text> : null}<Text style={styles.summary}>{events.length} location event{events.length === 1 ? '' : 's'} · {visits.length} visit pin{visits.length === 1 ? '' : 's'}</Text></View>
    </View> : null}
    <Modal visible={datePickerOpen} transparent animationType="fade" onRequestClose={() => setDatePickerOpen(false)}><View style={styles.dateModalBackdrop}><View style={styles.dateModalCard}><View style={styles.dateModalHeader}><Text style={styles.dateModalTitle}>Select date</Text><Pressable onPress={() => setDatePickerOpen(false)}><Text style={styles.dateModalClose}>×</Text></Pressable></View><View style={styles.calendarHeader}><Pressable accessibilityLabel="Previous month" onPress={() => setPickerMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} style={styles.calendarArrow}><Text style={styles.calendarArrowText}>‹</Text></Pressable><Text style={styles.calendarMonth}>{monthLabel(pickerMonth)}</Text><Pressable accessibilityLabel="Next month" onPress={() => setPickerMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))} style={styles.calendarArrow}><Text style={styles.calendarArrowText}>›</Text></Pressable></View><View style={styles.weekdayRow}>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <Text key={day} style={styles.weekday}>{day}</Text>)}</View><View style={styles.calendarGrid}>{dateOptions.map((value, index) => value ? <Pressable key={value} accessibilityRole="button" accessibilityLabel={`Select ${dateLabel(value)}`} onPress={() => selectDate(value)} style={[styles.calendarDay, value === trackingDate && styles.calendarDaySelected]}><Text style={[styles.calendarDayText, value === trackingDate && styles.calendarDayTextSelected]}>{new Date(`${value}T00:00:00`).getDate()}</Text></Pressable> : <View key={`empty-${index}`} style={styles.calendarDay} />)}</View></View></View></Modal>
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
  dateButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: '#F6F8F9', marginBottom: spacing.sm },
  dateButtonText: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  dateChevron: { color: colors.blue, fontSize: 25, fontWeight: '900' },
  dateModalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10, 27, 38, 0.48)' },
  dateModalCard: { maxHeight: '72%', padding: spacing.md, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: colors.white },
  dateModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  dateModalTitle: { color: colors.navy, fontSize: 18, fontWeight: '900' },
  dateModalClose: { color: colors.navy, fontSize: 26, fontWeight: '700' },
  calendarHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  calendarArrow: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#E5F2FC' },
  calendarArrowText: { color: colors.blue, fontSize: 26, lineHeight: 28, fontWeight: '800' },
  calendarMonth: { color: colors.navy, fontSize: 16, fontWeight: '900' },
  weekdayRow: { flexDirection: 'row', marginBottom: spacing.xs },
  weekday: { width: '14.2857%', color: colors.muted, fontSize: 11, fontWeight: '800', textAlign: 'center' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarDay: { width: '14.2857%', height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21 },
  calendarDaySelected: { backgroundColor: colors.blue },
  calendarDayText: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  calendarDayTextSelected: { color: colors.white, fontWeight: '900' },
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
