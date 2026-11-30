import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme';
import BrandMark from './BrandMark';
import { useAuth } from '../context/AuthContext';

export default function AppHeader({ title, subtitle }) {
  const { signOut, user } = useAuth();
  const [menuVisible, setMenuVisible] = useState(false);
  const profileName = user?.emp_name || user?.employee_name || user?.name || user?.login_id || 'Field user';
  const profileRole = user?.designation || user?.role || 'Field executive';
  const profileInitials = profileName.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();

  return (
    <View style={styles.header}>
      <View style={styles.identity}><BrandMark inverse /><View style={styles.divider} /><View><Text style={styles.title}>{title}</Text>{subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}</View></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Open profile menu" onPress={() => setMenuVisible((visible) => !visible)} style={styles.profile}>
        <Text style={styles.profileInitials}>{profileInitials}</Text>
        <View>
          <Text style={styles.profileName} numberOfLines={1}>{profileName}</Text>
          <Text style={styles.profileRole} numberOfLines={1}>{profileRole}</Text>
        </View>
      </Pressable>
      {menuVisible ? <View style={styles.menu}><Text style={styles.menuTitle}>Account</Text><Pressable accessibilityRole="button" onPress={signOut} style={styles.menuButton}><Text style={styles.menuButtonText}>Sign out</Text></Pressable></View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { position: 'relative', zIndex: 2, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.md, marginBottom: spacing.lg, borderRadius: 18, backgroundColor: colors.navy, gap: spacing.md },
  identity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  divider: { width: 1, height: 36, backgroundColor: '#5D7E8B' },
  title: { color: colors.white, fontSize: 20, fontWeight: '800' },
  subtitle: { color: '#B5CDD5', fontSize: 11, marginTop: 3 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  profileInitials: { width: 38, height: 38, paddingTop: 9, borderRadius: 19, backgroundColor: colors.green, color: colors.white, fontWeight: '800', textAlign: 'center' },
  profileName: { color: colors.white, fontWeight: '700', fontSize: 12 },
  profileRole: { color: '#B5CDD5', fontSize: 10, marginTop: 2 },
  menu: { position: 'absolute', top: 68, right: spacing.md, width: 150, padding: spacing.sm, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  menuTitle: { color: colors.muted, fontSize: 11, padding: spacing.sm },
  menuButton: { borderRadius: 8, padding: spacing.sm, backgroundColor: colors.blueLight },
  menuButtonText: { color: colors.blue, fontSize: 13, fontWeight: '800' },
});
