import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme';
import BrandMark from './BrandMark';
import ProfileMenu from './ProfileMenu';
import { useAuth } from '../context/AuthContext';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { useAppContext } from '../context/AppContext';

export default function AppHeader({ title, subtitle, showBrand = true, showProfile = true, rightContent = null, mobileCompact = false }) {
  const { signOut, user } = useAuth();
  const { activeRoute, setActiveRoute } = useAppContext();
  const { isLandscape } = useResponsiveLayout();
  const showHeaderBrand = showBrand && !isLandscape;
  const showBack = activeRoute !== 'dashboard';

  return (
    <View style={[styles.header, mobileCompact && styles.mobileHeader]}>
      <View style={[styles.identity, mobileCompact && styles.mobileIdentity]}>{showBack ? <Pressable accessibilityRole="button" accessibilityLabel="Go back to Dashboard" onPress={() => setActiveRoute('dashboard')} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable> : null}{showHeaderBrand ? <><BrandMark inverse compact={mobileCompact} header /><View style={styles.divider} /></> : null}<View style={mobileCompact && styles.mobileTitleCopy}><Text style={styles.title}>{title}</Text>{subtitle ? <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text> : null}</View></View>
      {rightContent}
      {showProfile ? <ProfileMenu user={user} onLogout={signOut} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { position: 'relative', zIndex: 2, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.md, marginBottom: spacing.lg, borderRadius: 18, backgroundColor: colors.navy, gap: spacing.md }, mobileHeader: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, marginBottom: spacing.md, borderRadius: 14 },
  identity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  mobileIdentity: { gap: 0 }, mobileTitleCopy: { flex: 1, minWidth: 0 },
  backButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255, 255, 255, 0.16)' },
  backText: { color: colors.white, fontSize: 29, lineHeight: 31, marginTop: -3 },
  divider: { width: 1, height: 36, backgroundColor: '#5D7E8B' },
  title: { color: colors.white, fontSize: 22, fontWeight: '800' },
  subtitle: { color: '#B5CDD5', fontSize: 11, marginTop: 3 },
});
