import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppContext } from '../context/AppContext';
import { colors, spacing } from '../theme';
import BrandMark from './BrandMark';
import UiIcon from './UiIcon';

const sidebarItems = [
  { key: 'dashboard', label: 'Dashboard', icon: 'home' },
  { key: 'routes', label: 'Route', icon: 'location' },
  { key: 'price-list', label: 'Price List', icon: 'layers' },
  { key: 'orders', label: 'POB / SOB', icon: 'cart' },
  { key: 'expenses', label: 'Expenses', icon: 'receipt' },
  { key: 'gps-tracking', label: 'GPS Tracking', icon: 'location' },
  { key: 'notifications', label: 'Notifications', icon: 'bell' },
  { key: 'settings', label: 'Settings', icon: 'settings' },
];

export default function SidebarNavigation() {
  const { activeRoute, setActiveRoute } = useAppContext();

  return <View style={styles.sidebar}>
    <View style={styles.brand}><BrandMark inverse /><Text style={styles.caption}>Field Sales Application</Text></View>
    <View style={styles.nav}>{sidebarItems.map((item) => <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: item.key === activeRoute }} onPress={() => setActiveRoute(item.key)} style={[styles.item, item.key === activeRoute && styles.activeItem]}>
      <UiIcon name={item.icon} color={colors.white} size={22} /><Text style={styles.label}>{item.label}</Text>
    </Pressable>)}</View>
  </View>;
}

const styles = StyleSheet.create({
  sidebar: { width: 224, paddingHorizontal: spacing.md, paddingTop: spacing.lg, backgroundColor: colors.navy },
  brand: { zIndex: 1, alignItems: 'center' },
  caption: { color: colors.white, fontSize: 11, fontWeight: '600', marginTop: 2 },
  nav: { zIndex: 1, marginTop: spacing.lg },
  item: { minHeight: 43, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, borderRadius: 11, marginBottom: spacing.xs },
  activeItem: { backgroundColor: colors.green },
  label: { color: colors.white, fontSize: 14, fontWeight: '700' },
});
