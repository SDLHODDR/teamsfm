import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAppContext } from '../context/AppContext';
import { navigationItems } from '../navigation/navigationItems';
import { colors, spacing } from '../theme';
import NavigationItem from './NavigationItem';

const compactNavigation = [
  { ...navigationItems[0], label: 'Dashboard' },
  { ...navigationItems[1], label: 'Route Plan' },
  navigationItems[4],
  { key: 'price-list', label: 'Price List', icon: 'layers' },
];

export default function BottomNavigation() {
  const { activeRoute, setActiveRoute } = useAppContext();

  return <View style={styles.bottomNav}>{compactNavigation.map((item) => <NavigationItem key={item.key} item={item} compact active={item.key === activeRoute} onPress={() => setActiveRoute(item.key)} />)}</View>;
}

const styles = StyleSheet.create({
  bottomNav: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', paddingHorizontal: spacing.sm, paddingTop: spacing.xs, paddingBottom: spacing.xs, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.border },
});
