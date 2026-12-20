import React, { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme';
import UiIcon from './UiIcon';

function firstValue(source, keys) {
  for (const key of keys) {
    const value = source?.[key];
    if (value !== undefined && value !== null && String(value).trim()) return String(value).trim();
  }
  return null;
}

function getEmployeeArea(employee) {
  const geography = employee?.geography || employee?.geo;
  const area = firstValue(employee, ['geo_name', 'geography_name', 'territory_name', 'area_name', 'region_name', 'hq_label', 'hq_name'])
    || firstValue(geography, ['geo_name', 'name', 'label', 'hq_label', 'hq_name']);
  if (!area) return 'PSR';
  return area.toLowerCase().startsWith('psr') ? area : `PSR - ${area}`;
}

function getEmployeePhoto(employee) {
  const photo = firstValue(employee, ['emp_pic', 'employee_pic', 'photo', 'image']);
  const apiBaseUrl = (process.env.EXPO_PUBLIC_API_BASE_URL || '').replace(/\/$/, '');
  if (!photo || !apiBaseUrl) return null;
  if (/^https?:\/\//i.test(photo)) return photo;
  return `${apiBaseUrl}/${photo.replace(/^\/+/, '')}`;
}

export default function ProfileMenu({ user, onLogout, compact = false }) {
  const [menuVisible, setMenuVisible] = useState(false);
  const [failedPhoto, setFailedPhoto] = useState(null);
  const profileName = firstValue(user, ['emp_name', 'employee_name', 'full_name', 'name', 'display_name', 'login_id']) || 'Employee';
  const profileRole = getEmployeeArea(user);
  const profilePhoto = getEmployeePhoto(user);

  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Open profile menu" onPress={() => setMenuVisible((visible) => !visible)} style={[styles.profile, compact && styles.compactProfile]}>
      <View style={styles.avatar}>{profilePhoto && failedPhoto !== profilePhoto ? <Image source={{ uri: profilePhoto }} onError={() => setFailedPhoto(profilePhoto)} style={styles.avatarImage} /> : <UiIcon name="user" color={colors.white} size={18} />}</View>
      {!compact ? <View><Text style={styles.profileName} numberOfLines={1}>{profileName}</Text><Text style={styles.profileRole} numberOfLines={1}>{profileRole}</Text></View> : null}
    </Pressable>
    <Modal transparent visible={menuVisible} animationType="fade" onRequestClose={() => setMenuVisible(false)}>
      <View style={styles.menuOverlay}><Pressable accessibilityLabel="Close profile menu" onPress={() => setMenuVisible(false)} style={styles.menuBackdrop} /><View style={styles.menu}>
        <Text style={styles.menuTitle}>Account</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Open profile" onPress={() => setMenuVisible(false)} style={styles.menuButton}><Text style={styles.menuButtonText}>Profile</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Log out" onPress={onLogout} style={[styles.menuButton, styles.logoutButton]}><Text style={[styles.menuButtonText, styles.logoutText]}>Logout</Text></Pressable>
      </View></View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, maxWidth: 180, minWidth: 0, flexShrink: 1 },
  compactProfile: { flexShrink: 0 },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, borderWidth: 2, borderColor: colors.white, overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },
  profileName: { maxWidth: 128, minWidth: 0, flexShrink: 1, color: colors.white, fontWeight: '700', fontSize: 13 },
  profileRole: { maxWidth: 128, minWidth: 0, flexShrink: 1, color: '#B5CDD5', fontSize: 10, marginTop: 2 },
  menuOverlay: { flex: 1, alignItems: 'flex-end' }, menuBackdrop: { ...StyleSheet.absoluteFillObject }, menu: { width: 150, marginTop: 82, marginRight: spacing.md, padding: spacing.sm, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  menuTitle: { color: colors.muted, fontSize: 11, padding: spacing.sm },
  menuButton: { borderRadius: 8, padding: spacing.sm, backgroundColor: colors.blueLight },
  logoutButton: { marginTop: spacing.xs, backgroundColor: '#FDEEEE' },
  menuButtonText: { color: colors.blue, fontSize: 13, fontWeight: '800' },
  logoutText: { color: '#B42318' },
});
