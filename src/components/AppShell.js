import React from 'react';
import { Platform, ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import { colors, spacing } from '../theme';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import SidebarNavigation from './SidebarNavigation';
import BottomNavigation from './BottomNavigation';

export default function AppShell({ children }) {
  const { isTablet, isLandscape } = useResponsiveLayout();
  const compact = !isTablet || !isLandscape;

  return <View style={[styles.safe, Platform.OS === 'ios' ? styles.iosInset : null]}><StatusBar barStyle="light-content" backgroundColor={colors.navy} /><View style={styles.container}>
    {!compact ? <SidebarNavigation /> : null}
    <View style={styles.content}><ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>{children}</ScrollView></View>
    {compact ? <BottomNavigation /> : null}
  </View></View>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, iosInset: { paddingTop: 44 }, container: { flex: 1, flexDirection: 'row' }, content: { flex: 1 }, scroll: { flexGrow: 1, padding: spacing.lg, paddingBottom: 96, maxWidth: 1440, width: '100%', alignSelf: 'center' } });
