import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme';
import BrandMark from './BrandMark';
import ProfileMenu from './ProfileMenu';
import { useAuth } from '../context/AuthContext';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';

export default function AppHeader({ title, subtitle, showBrand = true, showProfile = true, rightContent = null, mobileCompact = false }) {
  const { signOut, user } = useAuth();
  const { isLandscape } = useResponsiveLayout();
  const showHeaderBrand = showBrand && !isLandscape;

  return (
    <View style={[styles.header, mobileCompact && styles.mobileHeader]}>
      <View style={[styles.identity, mobileCompact && styles.mobileIdentity]}>{showHeaderBrand ? <><BrandMark inverse compact={mobileCompact} header /><View style={styles.divider} /></> : null}<View style={mobileCompact && styles.mobileTitleCopy}><Text style={styles.title}>{title}</Text>{subtitle ? <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text> : null}</View></View>
      {rightContent}
      {showProfile ? <ProfileMenu user={user} onLogout={signOut} compact={mobileCompact} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { position: 'relative', zIndex: 2, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.md, marginBottom: spacing.lg, borderRadius: 18, backgroundColor: colors.navy, gap: spacing.md }, mobileHeader: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, marginBottom: spacing.md, borderRadius: 14 },
  identity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  mobileIdentity: { gap: 0 }, mobileTitleCopy: { flex: 1, minWidth: 0 },
  divider: { width: 1, height: 36, backgroundColor: '#5D7E8B' },
  title: { color: colors.white, fontSize: 22, fontWeight: '800' },
  subtitle: { color: '#B5CDD5', fontSize: 11, marginTop: 3 },
});
