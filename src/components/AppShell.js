import React from 'react';
import { Platform, ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import { colors, spacing } from '../theme';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import SidebarNavigation from './SidebarNavigation';
import BottomNavigation from './BottomNavigation';
import { DashboardStatusModern } from './dashboard/DashboardSections';
import { useAuth } from '../context/AuthContext';

export default function AppShell({ children }) {
  const { isLandscape } = useResponsiveLayout();
  const compact = !isLandscape;
  const { signOut } = useAuth();

  return <View style={[styles.safe, Platform.OS === 'ios' ? styles.iosInset : null]}><StatusBar barStyle="light-content" backgroundColor={colors.navy} /><View style={styles.container}>
    {!compact ? <SidebarNavigation /> : null}
    <View style={styles.content}><ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}><View style={styles.scrollBody}>{children}</View><View style={styles.footerDock}><DashboardStatusModern signOut={signOut} compact={compact} /></View></ScrollView></View>
    {compact ? <BottomNavigation /> : null}
  </View></View>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, iosInset: { paddingTop: 44 }, container: { flex: 1, flexDirection: 'row' }, content: { flex: 1 }, scroll: { flexGrow: 1, padding: spacing.lg, paddingBottom: 72, maxWidth: 1440, width: '100%', alignSelf: 'center' }, scrollBody: { flexGrow: 1 }, footerDock: { marginTop: 'auto' } });
