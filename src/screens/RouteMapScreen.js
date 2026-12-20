import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Callout, Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import AppHeader from '../components/AppHeader';
import CustomerFormModal from '../components/dashboard/CustomerFormModal';
import { authService } from '../services/authService';
import { colors, spacing } from '../theme';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';

const defaultRegion = { latitude: 20.5937, longitude: 78.9629, latitudeDelta: 15, longitudeDelta: 15 };

function coordinateFrom(value) {
  if (!value) return null;
  if (typeof value === 'object' && Number.isFinite(Number(value.latitude)) && Number.isFinite(Number(value.longitude))) return { latitude: Number(value.latitude), longitude: Number(value.longitude) };
  const match = String(value).match(/@?(-?\d+(?:\.\d+)?)[, ]+(-?\d+(?:\.\d+)?)/);
  return match ? { latitude: Number(match[1]), longitude: Number(match[2]) } : null;
}

function customerCoordinate(customer) {
  return coordinateFrom(customer.coordinates || customer.coordinate || customer.location || customer.location_url || customer.map_location || {
    latitude: customer.latitude || customer.lat || customer.geo_latitude || customer.customer_latitude,
    longitude: customer.longitude || customer.lng || customer.lon || customer.geo_longitude || customer.customer_longitude,
  });
}

function normalizeRoutes(payload) {
  const values = payload?.routes || payload?.data?.routes || [];
  return (Array.isArray(values) ? values : []).map((route) => ({ id: Number(route.route_id || route.id), town: route.town || route.route_name || 'Route', customerCount: Number(route.customer_count || 0), verifiedCount: Number(route.verified_count || 0), unverifiedCount: Number(route.unverified_count || 0) })).filter((route) => route.id > 0);
}

function normalizeCustomers(payload) {
  const values = payload?.customers || payload?.data?.customers || [];
  return (Array.isArray(values) ? values : []).map((customer) => ({ customer_id: Number(customer.customer_id || customer.id), id: Number(customer.customer_id || customer.id), name: customer.name || customer.customer_name || 'Customer', type: customer.customer_type || 'Customer', customer_type: customer.customer_type || 'Customer', verified: customer.verified === true, location_url: customer.location_url || '', coordinate: customerCoordinate(customer) })).filter((customer) => customer.id > 0);
}

function RouteSummary({ route, selected, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.routeCard, selected && styles.routeCardSelected]}><View style={[styles.routeIcon, selected && styles.routeIconSelected]}><Text style={styles.routeIconText}>R</Text></View><View style={styles.routeText}><Text style={styles.routeTown} numberOfLines={1}>{route.town}</Text><Text style={styles.routeMeta}>{route.customerCount} customers · {route.unverifiedCount} pending</Text></View><Text style={[styles.routeArrow, selected && styles.routeArrowSelected]}>›</Text></Pressable>;
}

export default function RouteMapScreen() {
  const { isTablet, isLandscape } = useResponsiveLayout();
  const [routes, setRoutes] = useState([]);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [status, setStatus] = useState('loading');
  const [customerStatus, setCustomerStatus] = useState('idle');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [error, setError] = useState('');
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    let active = true;
    authService.getRoutes().then((payload) => {
      if (!active) return;
      const loadedRoutes = normalizeRoutes(payload);
      setRoutes(loadedRoutes);
      setSelectedRouteId(loadedRoutes[0]?.id || null);
      setStatus('ready');
    }).catch((requestError) => { if (active) { setError(requestError.message || 'Unable to load routes.'); setStatus('error'); } });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedRouteId) return undefined;
    let active = true;
    authService.getRouteCustomers(selectedRouteId).then((payload) => { if (active) { setCustomers(normalizeCustomers(payload)); setCustomerStatus('ready'); } }).catch((requestError) => { if (active) { setCustomers([]); setError(requestError.message || 'Unable to load route customers.'); setCustomerStatus('error'); } });
    return () => { active = false; };
  }, [selectedRouteId]);

  const selectedRoute = routes.find((route) => route.id === selectedRouteId);
  const mappedCustomers = useMemo(() => customers.filter((customer) => customer.coordinate), [customers]);
  const region = mappedCustomers.length ? { ...mappedCustomers[0].coordinate, latitudeDelta: mappedCustomers.length > 1 ? 0.12 : 0.06, longitudeDelta: mappedCustomers.length > 1 ? 0.12 : 0.06 } : defaultRegion;
  const contentDirection = isTablet && isLandscape ? styles.contentLandscape : styles.contentStacked;
  const selectRoute = (routeId) => { setCustomerStatus('loading'); setSelectedRouteId(routeId); };
  const onCustomerUpdated = (updatedCustomer) => {
    const updatedId = Number(updatedCustomer?.customer_id || updatedCustomer?.id);
    setCustomers((current) => current.map((customer) => customer.id === updatedId
      ? normalizeCustomers({ customers: [{ ...customer, ...updatedCustomer }] })[0] || customer
      : customer));
  };

  return <><View><AppHeader title="Routes & Customers" subtitle="Select a route to review its customer coverage." />{status === 'loading' ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading assigned routes…</Text></View> : null}{status === 'error' ? <View style={styles.state}><Text style={styles.errorTitle}>Routes unavailable</Text><Text style={styles.stateText}>{error}</Text></View> : null}{status === 'ready' ? <View style={[styles.content, contentDirection]}><View style={styles.mapPanel}><MapView provider={PROVIDER_GOOGLE} style={styles.map} initialRegion={region} region={region} loadingEnabled onMapReady={() => setMapReady(true)}>{mappedCustomers.length > 1 ? <Polyline coordinates={mappedCustomers.map((customer) => customer.coordinate)} strokeColor={colors.green} strokeWidth={4} geodesic /> : null}{mappedCustomers.map((customer) => <Marker key={customer.id} coordinate={customer.coordinate} pinColor={customer.verified ? colors.green : colors.blue}><Callout><View style={styles.callout}><Text style={styles.calloutName}>{customer.name}</Text><Text style={styles.calloutType}>{customer.type} · {customer.verified ? 'Verified' : 'Pending verification'}</Text></View></Callout></Marker>)}</MapView>{mappedCustomers.length === 0 ? <View style={styles.mapNotice}><Text style={styles.mapNoticeTitle}>{mapReady ? 'No customer locations yet' : 'Map is loading'}</Text><Text style={styles.mapNoticeText}>{mapReady ? 'This route response has no latitude/longitude values to plot. Customer details are available on the right.' : 'If the map remains blank, rebuild the Android app after checking the Google Maps SDK and API-key restrictions.'}</Text></View> : null}<View style={styles.mapBadge}><View style={styles.liveDot} /><Text style={styles.mapBadgeText}>{mappedCustomers.length ? `${mappedCustomers.length} plotted locations` : mapReady ? 'Map ready' : 'Loading map'}</Text></View></View><View style={styles.routePanel}><Text style={styles.panelTitle}>Assigned routes</Text><Text style={styles.panelSubtitle}>Tap a route to show its details below</Text><View style={styles.routeList}>{routes.map((route) => <RouteSummary key={route.id} route={route} selected={route.id === selectedRouteId} onPress={() => selectRoute(route.id)} />)}</View>{selectedRoute ? <View style={styles.customerPanel}><View style={styles.customerHeader}><View style={styles.customerHeaderCopy}><Text style={styles.panelTitle}>Route details</Text><Text style={styles.selectedRouteName}>{selectedRoute.town}</Text></View><Text style={styles.routeId}>Route {selectedRoute.id}</Text></View><View style={styles.routeStats}><Text style={styles.routeStat}><Text style={styles.routeStatValue}>{selectedRoute.customerCount}</Text> customers</Text><Text style={styles.routeStat}><Text style={styles.routeStatValue}>{selectedRoute.verifiedCount}</Text> verified</Text><Text style={styles.routeStat}><Text style={styles.routeStatValue}>{selectedRoute.unverifiedCount}</Text> pending</Text></View><Text style={styles.panelSubtitle}>{customerStatus === 'loading' ? 'Loading customers…' : `${customers.length} customers returned`}</Text>{customerStatus === 'error' ? <Text style={styles.errorSmall}>{error}</Text> : customers.map((customer) => <Pressable key={customer.id} onPress={() => setSelectedCustomer(customer)} style={styles.customerRow}><View style={[styles.customerDot, { backgroundColor: customer.verified ? colors.green : colors.warning }]} /><View style={styles.customerText}><Text style={styles.customerName}>{customer.name}</Text><Text style={styles.customerType}>{customer.type}</Text></View><Text style={styles.customerStatus}>{customer.verified ? 'Verified' : 'Add location'}</Text></Pressable>)}</View> : null}</View></View> : null}</View><CustomerFormModal visible={Boolean(selectedCustomer)} routeId={selectedRouteId} customer={selectedCustomer} onClose={() => setSelectedCustomer(null)} onUpdated={onCustomerUpdated} /></>;
}

const styles = StyleSheet.create({
  pageIntro: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.navy, borderRadius: 16, padding: spacing.lg, marginBottom: spacing.md, gap: spacing.md }, eyebrow: { color: colors.green, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 }, introTitle: { color: colors.white, fontSize: 19, fontWeight: '800', marginTop: 6 }, introText: { color: '#B5CDD5', fontSize: 12, lineHeight: 18, marginTop: 4, maxWidth: 620 }, routeCount: { alignItems: 'center', minWidth: 90 }, routeCountValue: { color: colors.green, fontSize: 24, fontWeight: '800' }, routeCountLabel: { color: colors.white, fontSize: 10, marginTop: 2 }, content: { gap: spacing.md }, contentStacked: { flexDirection: 'column' }, contentLandscape: { flexDirection: 'row', alignItems: 'flex-start' }, mapPanel: { minHeight: 420, flex: 1, overflow: 'hidden', borderRadius: 16, backgroundColor: '#DCEBF0', borderWidth: 1, borderColor: colors.border, position: 'relative' }, map: { ...StyleSheet.absoluteFillObject }, mapNotice: { position: 'absolute', alignSelf: 'center', top: '38%', maxWidth: 300, padding: spacing.md, borderRadius: 12, backgroundColor: '#FFFFFFEE', borderWidth: 1, borderColor: colors.border }, mapNoticeTitle: { color: colors.ink, fontSize: 13, fontWeight: '800', textAlign: 'center' }, mapNoticeText: { color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 5 }, mapBadge: { position: 'absolute', top: spacing.md, left: spacing.md, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 16, backgroundColor: colors.white }, mapBadgeText: { color: colors.ink, fontSize: 10, fontWeight: '700' }, liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.green }, routePanel: { width: 330, padding: spacing.md, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, panelTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' }, panelSubtitle: { color: colors.muted, fontSize: 11, marginTop: 3 }, routeList: { gap: 8, marginTop: spacing.md }, routeCard: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: spacing.sm, borderRadius: 11, borderWidth: 1, borderColor: colors.border }, routeCardSelected: { backgroundColor: colors.blueLight, borderColor: '#A7CFD9' }, routeIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: colors.canvas }, routeIconSelected: { backgroundColor: colors.blue }, routeIconText: { color: colors.blue, fontSize: 12, fontWeight: '900' }, routeText: { flex: 1 }, routeTown: { color: colors.ink, fontSize: 12, fontWeight: '800' }, routeMeta: { color: colors.muted, fontSize: 10, marginTop: 3 }, routeArrow: { color: colors.muted, fontSize: 22 }, routeArrowSelected: { color: colors.blue }, customerPanel: { marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }, customerHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm }, customerHeaderCopy: { flex: 1 }, selectedRouteName: { color: colors.ink, fontSize: 13, fontWeight: '800', marginTop: 5 }, routeId: { color: colors.muted, fontSize: 10, fontWeight: '700' }, routeStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: spacing.sm, marginBottom: spacing.sm }, routeStat: { color: colors.muted, fontSize: 10 }, routeStatValue: { color: colors.blue, fontWeight: '800' }, customerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.border }, customerDot: { width: 7, height: 7, borderRadius: 4 }, customerText: { flex: 1 }, customerName: { color: colors.ink, fontSize: 12, fontWeight: '700' }, customerType: { color: colors.muted, fontSize: 10, marginTop: 2 }, customerStatus: { color: colors.muted, fontSize: 10 }, callout: { padding: 4, minWidth: 150 }, calloutName: { color: colors.ink, fontWeight: '800', fontSize: 12 }, calloutType: { color: colors.muted, fontSize: 10, marginTop: 3 }, state: { padding: spacing.xl, alignItems: 'center', borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, stateText: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: spacing.sm }, errorTitle: { color: colors.ink, fontWeight: '800' }, errorSmall: { color: '#B04A4A', fontSize: 10, lineHeight: 15, marginTop: spacing.sm },
});
