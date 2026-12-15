import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { colors, spacing } from '../theme';
import BrandMark from './BrandMark';
import UiIcon from './UiIcon';

const sidebarItems = [
  { key: 'dashboard', label: 'Dashboard', icon: 'home' },
  { key: 'routes', label: 'Route', icon: 'location' },
  { key: 'gps-tracking', label: 'GPS Tracking', icon: 'location' },
  { key: 'price-list', label: 'Price List', icon: 'layers' },
  { key: 'orders', label: 'POB/SOB', icon: 'cart' },
  { key: 'settings', label: 'Settings', icon: 'settings' },
];

export default function SidebarNavigation() {
  const { activeRoute, setActiveRoute } = useAppContext();
  const { user } = useAuth();
  const employeeId = String(user?.login_id || user?.loginId || user?.emp_code || user?.employee_code || user?.emp_id || user?.employee_id || '').trim().padStart(5, '0');
  const canTrack = ['00575', '01803'].includes(employeeId);

  return <View style={styles.sidebar}>
    <View style={styles.brand}><BrandMark inverse /><Text style={styles.caption}>Field Sales Application</Text></View>
    <View style={styles.nav}>{sidebarItems.filter((item) => item.key !== 'gps-tracking' || canTrack).map((item) => <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: item.key === activeRoute }} onPress={() => setActiveRoute(item.key)} style={[styles.item, item.key === activeRoute && styles.activeItem]}>
      <UiIcon name={item.icon} color={colors.white} size={22} /><Text style={styles.label}>{item.label}</Text>
    </Pressable>)}</View>
  </View>;
}

const styles = StyleSheet.create({
  sidebar: { width: 224, paddingHorizontal: spacing.md, paddingTop: spacing.lg, backgroundColor: colors.navy },
  brand: { zIndex: 1, alignItems: 'center', paddingBottom: spacing.sm },
  caption: { color: colors.white, fontSize: 12, fontWeight: '600', marginTop: 2 },
  nav: { zIndex: 1, marginTop: spacing.lg },
  item: { minHeight: 43, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, borderRadius: 11, marginBottom: spacing.xs },
  activeItem: { backgroundColor: colors.green },
  label: { color: colors.white, fontSize: 15, fontWeight: '700' },
});
