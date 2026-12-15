import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import AppHeader from '../components/AppHeader';
import CustomerFormModal from '../components/dashboard/CustomerFormModal';
import { authService } from '../services/authService';
import { colors, spacing } from '../theme';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';

function normalizeRoutes(payload) {
  const values = payload?.routes || payload?.data?.routes || [];
  return (Array.isArray(values) ? values : [])
    .map((route) => ({
      id: Number(route.route_id || route.id),
      town: route.town || route.route_name || 'Route',
      customerCount: Number(route.customer_count || 0),
      verifiedCount: Number(route.verified_count || 0),
      unverifiedCount: Number(route.unverified_count || 0),
    }))
    .filter((route) => route.id > 0);
}

function isVerified(value) {
  return value === true || value === 1 || ['1', 'true', 'yes', 'y', 'verified'].includes(String(value || '').trim().toLowerCase());
}

function normalizeCustomers(payload) {
  const values = payload?.customers || payload?.route_customers || payload?.data?.customers || payload?.data?.route_customers || (Array.isArray(payload?.data) ? payload.data : []);
  return (Array.isArray(values) ? values : [])
    .map((customer) => ({
      customer_id: Number(customer.customer_id || customer.id),
      name: customer.name || customer.customer_name || 'Customer',
      customer_type: customer.customer_type || 'Customer',
      verified: isVerified(customer.verified ?? customer.consent_flag ?? customer.consentFlag),
      verified_on: customer.verified_on || null,
      primary_phone: customer.primary_phone || '',
      otp_pending: isVerified(customer.otp_pending ?? customer.otpPending),
    }))
    .filter((customer) => customer.customer_id > 0);
}

function RouteCount({ label, value, tone }) {
  const verified = tone === 'verified';
  return <View accessibilityLabel={`${value} ${label}`} style={[styles.countBadge, verified ? styles.countVerified : styles.countPending]}>
    <View style={[styles.countSymbol, verified ? styles.countSymbolVerified : styles.countSymbolPending]}>
      <Text style={styles.countSymbolText}>{verified ? '\u2713' : '\u00D7'}</Text>
    </View>
    <Text style={styles.countValue}>{value}</Text>
  </View>;
}

function RouteCard({ route, onPress }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.routeCard, pressed && styles.routeCardPressed]}>
    <View style={styles.routeCardHeader}>
      <View style={styles.routeIcon}><Text style={styles.routeIconText}>{route.id}</Text></View>
      <Text style={styles.routeTown} numberOfLines={2}>{route.town}</Text>
      <Text style={styles.routeArrow}>{'\u203A'}</Text>
    </View>
    <Text style={styles.routeMeta}>Route No. {route.id} - {route.customerCount} customers</Text>
    <View style={styles.counts}>
      <RouteCount label="Verified" value={route.verifiedCount} tone="verified" />
      <RouteCount label="Unverified" value={route.unverifiedCount} tone="pending" />
    </View>
  </Pressable>;
}

function CustomerRow({ customer, onPress }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.customerRow}>
    <View style={[styles.customerDot, { backgroundColor: customer.verified ? colors.green : colors.warning }]} />
    <View style={styles.customerMain}>
      <Text style={styles.customerName} numberOfLines={2}>{customer.name}</Text>
      <Text style={styles.customerMeta}>{customer.customer_type}{customer.primary_phone ? ` - ${customer.primary_phone}` : ''}</Text>
    </View>
    <Text style={[styles.customerStatus, customer.verified ? styles.verifiedText : styles.pendingText]}>{customer.verified ? 'Verified' : 'Pending'}</Text>
  </Pressable>;
}

export default function RouteListScreen() {
  const { isTablet, isLandscape } = useResponsiveLayout();
  const [routes, setRoutes] = useState([]);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [status, setStatus] = useState('loading');
  const [customerStatus, setCustomerStatus] = useState('idle');
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  const loadRoutes = async () => {
    setError('');
    try {
      const payload = await authService.getRoutes();
      setRoutes(normalizeRoutes(payload));
      setStatus('ready');
    } catch (requestError) {
      setError(requestError.message || 'Unable to load routes.');
      setStatus('error');
    }
  };

  useEffect(() => {
    const request = setTimeout(loadRoutes, 0);
    return () => clearTimeout(request);
  }, []);

  const loadCustomers = async (route) => {
    setSelectedRoute(route);
    setCustomerStatus('loading');
    setCustomers([]);
    setError('');
    try {
      const payload = await authService.getRouteCustomers(route.id);
      setCustomers(normalizeCustomers(payload));
      setCustomerStatus('ready');
    } catch (requestError) {
      setError(requestError.message || 'Unable to load route customers.');
      setCustomerStatus('error');
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      await loadRoutes();
      if (selectedRoute) await loadCustomers(selectedRoute);
    } finally {
      setRefreshing(false);
    }
  };

  const onCustomerUpdated = () => {
    if (selectedRoute) loadCustomers(selectedRoute);
  };

  return <View>
    <AppHeader mobileCompact={!isLandscape} title="Route List" subtitle="Review assigned routes and their customers." />
    <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />} contentContainerStyle={styles.page}>
      {status === 'loading' ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading routes...</Text></View> : null}
      {status === 'error' ? <View style={styles.state}><Text style={styles.errorTitle}>Routes unavailable</Text><Text style={styles.stateText}>{error}</Text><Pressable onPress={loadRoutes} style={styles.retry}><Text style={styles.retryText}>Retry</Text></Pressable></View> : null}
      {status === 'ready' && routes.length === 0 ? <View style={styles.state}><Text style={styles.errorTitle}>No routes found</Text><Text style={styles.stateText}>The API returned no assigned routes.</Text></View> : null}
      {status === 'ready' && !selectedRoute ? <View style={[styles.routeGrid, !isTablet && styles.routeGridPhone]}>{routes.map((route) => <View key={route.id} style={[styles.routeCardWrapper, isTablet ? styles.routeCardTablet : styles.routeCardPhone]}><RouteCard route={route} onPress={() => loadCustomers(route)} /></View>)}</View> : null}
      {selectedRoute ? <View style={styles.customerPanel}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to route list" onPress={() => { setSelectedRoute(null); setCustomers([]); setCustomerStatus('idle'); }} style={styles.backButton}>
          <Text style={styles.backButtonText}>{'\u2039'} Route List</Text>
        </Pressable>
        <Text style={styles.panelTitle}>Route No. {selectedRoute.id} - {selectedRoute.town}</Text>
        <Text style={styles.panelSubtitle}>{customerStatus === 'loading' ? 'Loading customers...' : `${customers.length} customers - ${selectedRoute.verifiedCount} verified - ${selectedRoute.unverifiedCount} unverified`}</Text>
        {customerStatus === 'error' ? <Text style={styles.errorSmall}>{error}</Text> : null}
        {customerStatus === 'ready' && customers.length === 0 ? <Text style={styles.emptyText}>No customers found.</Text> : null}
        {customers.map((customer) => <CustomerRow key={customer.customer_id} customer={customer} onPress={() => setSelectedCustomer(customer)} />)}
      </View> : null}
    </ScrollView>
    <CustomerFormModal visible={Boolean(selectedCustomer)} routeId={selectedRoute?.id} customer={selectedCustomer} onClose={() => setSelectedCustomer(null)} onUpdated={onCustomerUpdated} />
  </View>;
}

const styles = StyleSheet.create({
  page: { paddingBottom: 120 },
  routeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }, routeGridPhone: { gap: spacing.sm },
  routeCardWrapper: { minWidth: 0 },
  routeCardPhone: { width: '46%' },
  routeCardTablet: { width: '31.8%' },
  routeCard: { minHeight: 124, padding: spacing.sm, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  routeCardPressed: { opacity: 0.78 },
  routeCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  routeIcon: { minWidth: 32, height: 32, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: colors.navy },
  routeIconText: { color: colors.white, fontSize: 14, fontWeight: '800' },
  routeTown: { flex: 1, color: colors.navy, fontSize: 14, fontWeight: '800' },
  routeArrow: { color: colors.navy, fontSize: 22 },
  routeMeta: { color: colors.muted, fontSize: 10, marginTop: 6 },
  counts: { flexDirection: 'row', gap: 5, marginTop: 8 },
  countBadge: { minWidth: 58, minHeight: 32, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  countVerified: { backgroundColor: '#E5F8F0' },
  countPending: { backgroundColor: '#FFF4E5' },
  countSymbol: { width: 21, height: 21, borderRadius: 11, borderWidth: 2, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  countSymbolVerified: { backgroundColor: '#22B59D' },
  countSymbolPending: { backgroundColor: '#E39A35' },
  countSymbolText: { color: colors.white, fontSize: 14, lineHeight: 16, fontWeight: '900' },
  countValue: { color: colors.navy, fontSize: 14, fontWeight: '800' },
  customerPanel: { marginTop: spacing.lg, padding: spacing.md, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  backButton: { alignSelf: 'flex-start', marginBottom: spacing.md, paddingVertical: 4, paddingRight: spacing.sm },
  backButtonText: { color: colors.blue, fontSize: 13, fontWeight: '800' },
  panelTitle: { color: colors.navy, fontSize: 17, fontWeight: '800' },
  panelSubtitle: { color: colors.muted, fontSize: 13, marginTop: 4, marginBottom: spacing.sm },
  customerRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 11, borderTopWidth: 1, borderTopColor: colors.border },
  customerDot: { width: 8, height: 8, borderRadius: 4 },
  customerMain: { flex: 1 },
  customerName: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  customerMeta: { color: colors.muted, fontSize: 12, marginTop: 3 },
  customerStatus: { fontSize: 12, fontWeight: '700' },
  verifiedText: { color: colors.green },
  pendingText: { color: colors.warning },
  state: { alignItems: 'center', padding: spacing.xl, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  stateText: { color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: spacing.sm },
  errorTitle: { color: colors.ink, fontWeight: '800' },
  errorSmall: { color: '#B04A4A', fontSize: 11, marginVertical: spacing.sm },
  emptyText: { color: colors.muted, fontSize: 12, paddingVertical: spacing.md },
  retry: { marginTop: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: 8, backgroundColor: colors.blue },
  retryText: { color: colors.white, fontWeight: '700' },
});
