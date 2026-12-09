import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme';
import BrandMark from './BrandMark';
import UiIcon from './UiIcon';
import { useAuth } from '../context/AuthContext';

function firstValue(source, keys) {
  for (const key of keys) {
    const value = source?.[key];
    if (value !== undefined && value !== null && String(value).trim()) return String(value).trim();
  }
  return null;
}

function getEmployeePhoto(employee) {
  const photo = firstValue(employee, ['emp_pic', 'employee_pic', 'photo', 'image']);
  const apiBaseUrl = (process.env.EXPO_PUBLIC_API_BASE_URL || '').replace(/\/$/, '');
  if (!photo || !apiBaseUrl) return null;
  if (/^https?:\/\//i.test(photo)) return photo;
  return `${apiBaseUrl}/${photo.replace(/^\/+/, '')}`;
}

function getEmployeeDesignation(employee) {
  const designation = employee?.designation;
  if (designation && typeof designation === 'object') {
    return firstValue(designation, ['name', 'label', 'designation_name', 'title']) || 'Employee';
  }
  return firstValue(employee, [
    'designation',
    'designation_name',
    'desig_name',
    'emp_designation',
    'employee_designation',
    'job_title',
    'post',
    'role',
    'user_role',
  ]) || 'Employee';
}

export default function AppHeader({ title, subtitle, showBrand = false, showProfile = true, rightContent = null }) {
  const { signOut, user } = useAuth();
  const [menuVisible, setMenuVisible] = useState(false);
  const [failedPhoto, setFailedPhoto] = useState(null);
  const profileName = firstValue(user, ['emp_name', 'employee_name', 'full_name', 'name', 'display_name', 'login_id']) || 'Employee';
  const profileRole = getEmployeeDesignation(user);
  const profilePhoto = getEmployeePhoto(user);

  return (
    <View style={styles.header}>
      <View style={styles.identity}>{showBrand ? <><BrandMark inverse /><View style={styles.divider} /></> : null}<View><Text style={styles.title}>{title}</Text>{subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}</View></View>
      {rightContent}
      {showProfile ? <Pressable accessibilityRole="button" accessibilityLabel="Open profile menu" onPress={() => setMenuVisible((visible) => !visible)} style={styles.profile}>
        <View style={styles.avatar}>{profilePhoto && failedPhoto !== profilePhoto ? <Image source={{ uri: profilePhoto }} onError={() => setFailedPhoto(profilePhoto)} style={styles.avatarImage} /> : <UiIcon name="user" color={colors.white} size={18} />}</View>
        <View>
          <Text style={styles.profileName} numberOfLines={1}>{profileName}</Text>
          <Text style={styles.profileRole} numberOfLines={1}>{profileRole}</Text>
        </View>
      </Pressable> : null}
      {menuVisible ? <View style={styles.menu}><Text style={styles.menuTitle}>Account</Text><Pressable accessibilityRole="button" onPress={signOut} style={styles.menuButton}><Text style={styles.menuButtonText}>Sign out</Text></Pressable></View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { position: 'relative', zIndex: 2, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.md, marginBottom: spacing.lg, borderRadius: 18, backgroundColor: colors.navy, gap: spacing.md },
  identity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  divider: { width: 1, height: 36, backgroundColor: '#5D7E8B' },
  title: { color: colors.white, fontSize: 22, fontWeight: '800' },
  subtitle: { color: '#B5CDD5', fontSize: 11, marginTop: 3 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, maxWidth: 180 },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, borderWidth: 2, borderColor: colors.white, overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },
  profileName: { maxWidth: 128, color: colors.white, fontWeight: '700', fontSize: 13 },
  profileRole: { color: '#B5CDD5', fontSize: 10, marginTop: 2 },
  menu: { position: 'absolute', top: 68, right: spacing.md, width: 150, padding: spacing.sm, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  menuTitle: { color: colors.muted, fontSize: 11, padding: spacing.sm },
  menuButton: { borderRadius: 8, padding: spacing.sm, backgroundColor: colors.blueLight },
  menuButtonText: { color: colors.blue, fontSize: 13, fontWeight: '800' },
});
