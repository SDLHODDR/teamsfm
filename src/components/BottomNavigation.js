import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { navigationItems } from '../navigation/navigationItems';
import { colors, spacing } from '../theme';
import NavigationItem from './NavigationItem';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';

const byKey = (key, label) => ({ ...navigationItems.find((item) => item.key === key), label });
const compactNavigation = [
  byKey('dashboard', 'Dashboard'),
  byKey('tour-plans', 'Tour Plans'),
  byKey('routes', 'Route'),
  byKey('orders', 'POB / SOB'),
  { key: 'price-list', label: 'Price List', icon: 'layers' },
];

export default function BottomNavigation() {
  const { activeRoute, setActiveRoute } = useAppContext();
  const { user } = useAuth();
  const { isTablet } = useResponsiveLayout();
  const phone = !isTablet;
  const employeeId = String(user?.login_id || user?.loginId || user?.emp_code || user?.employee_code || user?.emp_id || user?.employee_id || '').trim().padStart(5, '0');
  const canTrack = ['00575', '01803'].includes(employeeId);
  const items = canTrack ? [...compactNavigation.slice(0, 3), byKey('gps-tracking', 'GPS Tracking'), ...compactNavigation.slice(3)] : compactNavigation;

  return <View style={styles.bottomNav}>{items.map((item) => <NavigationItem key={item.key} item={item} compact iconOnly={phone} active={item.key === activeRoute} onPress={() => setActiveRoute(item.key)} />)}</View>;
}

const styles = StyleSheet.create({
  bottomNav: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', paddingHorizontal: spacing.sm, paddingTop: spacing.xs, paddingBottom: spacing.xs, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.border },
});
