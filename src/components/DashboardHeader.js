import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import BrandMark from './BrandMark';
import UiIcon from './UiIcon';
import { colors, spacing } from '../theme';

export default function DashboardHeader({ compact, employeeName, employeeArea, employeeDetails = [], employeePhoto, greeting, date, signOut, sidebarLayout }) {
  const [menuVisible, setMenuVisible] = useState(false);
  const [failedPhoto, setFailedPhoto] = useState(null);
  const employeeMeta = employeeDetails.length > 0 ? (
    <View style={[styles.detailsLine, compact && styles.compactDetailsLine]}>
      <Text style={[styles.detailLineText, compact && styles.compactDetailLineText]}>{employeeDetails.join(' | ')}</Text>
    </View>
  ) : null;

  return <View style={[styles.header, compact && styles.compactHeader]}>
      <View style={[styles.headerSurface, compact && styles.compactSurface]}>
      <View style={styles.headerTop}>{sidebarLayout ? <View><Text style={styles.greeting}>{greeting}, {employeeName}</Text><Text style={styles.subtitle}>{employeeArea}</Text>{employeeMeta}</View> : <BrandMark inverse />}<View style={styles.headerRight}><View style={styles.headerTools}>
        <UiIcon name="bell" color={colors.white} size={21} /><Pressable accessibilityRole="button" accessibilityLabel="Open profile menu" onPress={() => setMenuVisible((visible) => !visible)} style={styles.userButton}>{employeePhoto && failedPhoto !== employeePhoto ? <Image source={{ uri: employeePhoto }} onError={() => setFailedPhoto(employeePhoto)} style={styles.userPhoto} /> : <UiIcon name="user" color={colors.white} size={18} />}</Pressable>
      </View>{sidebarLayout ? <Text style={styles.date}>{date}</Text> : null}</View></View>
      {!sidebarLayout ? <View style={styles.greetingRow}><View><Text style={styles.greeting}>{greeting}, {employeeName}</Text><Text style={styles.subtitle}>{employeeArea}</Text>{employeeMeta}</View><Text style={styles.date}>{date}</Text></View> : null}
      <View style={styles.hillBlue} /><View style={styles.hillGreen} />
    </View>
    {menuVisible ? <View style={styles.profileMenu}>
      <Pressable accessibilityRole="button" onPress={() => setMenuVisible(false)} style={styles.menuButton}><Text style={styles.menuButtonText}>My Profile</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={signOut} style={styles.menuButton}><Text style={[styles.menuButtonText, styles.logoutText]}>Logout</Text></Pressable>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  header: { minHeight: 176, borderRadius: 18, marginTop: spacing.sm, marginBottom: spacing.md, position: 'relative', zIndex: 3 },
  headerSurface: { flex: 1, minHeight: 176, padding: spacing.md, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.navy },
  compactHeader: { minHeight: 150, marginHorizontal: -spacing.md, marginTop: spacing.sm, borderRadius: 0 },
  compactSurface: { minHeight: 150, borderRadius: 0 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerRight: { alignItems: 'flex-end' },
  headerTools: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  userButton: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: colors.white, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, userPhoto: { width: '100%', height: '100%' },
  greetingRow: { zIndex: 2, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: spacing.md },
  greeting: { color: colors.white, fontSize: 25, fontWeight: '800' }, subtitle: { color: colors.white, fontSize: 14, fontWeight: '800', marginTop: 5, textShadowColor: 'rgba(0, 0, 0, 0.35)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 }, details: { marginTop: 4, maxWidth: 275 }, detailText: { color: 'rgba(255, 255, 255, 0.88)', fontSize: 11, lineHeight: 15 }, compactDetails: { paddingVertical: 3, paddingHorizontal: 6, borderRadius: 6, backgroundColor: 'rgba(231, 248, 232, 0.92)' }, compactDetailText: { color: '#163A4B', fontWeight: '700' }, date: { color: colors.white, fontSize: 13, marginTop: 6 },
  profileMenu: { position: 'absolute', top: 56, right: spacing.md, width: 156, padding: spacing.xs, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  menuButton: { paddingHorizontal: spacing.sm, paddingVertical: 10, borderRadius: 8 },
  menuButtonText: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  logoutText: { color: colors.blue },
  hillBlue: { position: 'absolute', bottom: -32, left: -20, right: -20, height: 76, borderRadius: 90, backgroundColor: '#177C9E', transform: [{ rotate: '-4deg' }] },
  hillGreen: { position: 'absolute', bottom: -27, left: -20, right: -20, height: 43, borderRadius: 90, backgroundColor: colors.green, transform: [{ rotate: '3deg' }] },
  detailsLine: { marginTop: 4, maxWidth: 300 }, detailLineText: { color: 'rgba(255, 255, 255, 0.88)', fontSize: 10, lineHeight: 14 }, compactDetailsLine: { paddingVertical: 5, paddingHorizontal: 7, borderRadius: 12, backgroundColor: '#E5F8F0', borderWidth: 1, borderColor: '#C8ECDC' }, compactDetailLineText: { color: '#163A4B', fontWeight: '700' },
});
