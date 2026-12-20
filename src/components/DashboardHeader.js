import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import BrandMark from './BrandMark';
import UiIcon from './UiIcon';
import ProfileMenu from './ProfileMenu';
import { useAuth } from '../context/AuthContext';
import { colors, spacing } from '../theme';

export default function DashboardHeader({ compact, phone, tabletPortrait, employeeName, employeeArea, employeeDetails = [], employeePhoto, greeting, date, signOut, sidebarLayout }) {
  const { user } = useAuth();
  const employeeMeta = employeeDetails.length > 0 ? (
    <View style={[styles.detailsLine, compact && styles.compactDetailsLine]}>
      <Text style={[styles.detailLineText, compact && styles.compactDetailLineText]}>{employeeDetails.join(' | ')}</Text>
    </View>
  ) : null;

  return <View style={[styles.header, compact && styles.compactHeader, tabletPortrait && styles.tabletPortraitHeader]}>
      <View style={[styles.headerSurface, compact && styles.compactSurface, tabletPortrait && styles.tabletPortraitSurface]}>
      <View style={[styles.headerTop, tabletPortrait && styles.tabletPortraitTop]}>{tabletPortrait ? <View style={styles.tabletPortraitIdentity}><BrandMark inverse compact header large /><View style={styles.tabletPortraitCopy}><Text style={styles.tabletPortraitGreeting}>{greeting}, {employeeName}</Text><Text style={styles.tabletPortraitSubtitle}>{employeeArea}</Text>{employeeMeta}</View></View> : sidebarLayout ? <View><Text style={styles.greeting}>{greeting}, {employeeName}</Text><Text style={styles.subtitle}>{employeeArea}</Text>{employeeMeta}</View> : <View style={styles.brandLeft}><BrandMark inverse width={phone ? 116 : 140} height={phone ? 52 : 62} /></View>}<View style={styles.headerRight}><View style={styles.headerTools}>
        <UiIcon name="bell" color={colors.white} size={21} /><ProfileMenu user={user} onLogout={signOut} compact={phone} />
      </View>{sidebarLayout ? <Text style={styles.date}>{date}</Text> : null}</View></View>{!sidebarLayout && !tabletPortrait ? <View style={[styles.greetingRow, phone && styles.phoneGreetingRow]}><View><Text style={styles.greeting}>{greeting}, {employeeName}</Text><Text style={styles.subtitle}>{employeeArea}</Text>{employeeMeta}</View></View> : null}
      {!sidebarLayout ? <View style={[styles.dateBand, tabletPortrait && styles.tabletPortraitDateBand]}><Text style={styles.dateBandText}>{date}</Text></View> : null}
      <View style={styles.hillBlue} /><View style={styles.hillGreen} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  header: { minHeight: 176, borderRadius: 18, marginTop: spacing.sm, marginBottom: spacing.md, position: 'relative', zIndex: 10, elevation: 10 },
  headerSurface: { flex: 1, minHeight: 176, padding: spacing.md, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.navy },
  compactHeader: { minHeight: 176, marginHorizontal: 0, marginTop: spacing.sm, borderRadius: 18 },
  compactSurface: { minHeight: 176, borderRadius: 18, paddingHorizontal: spacing.md }, tabletPortraitHeader: { minHeight: 190, marginHorizontal: 0, marginTop: spacing.sm, borderRadius: 18 }, tabletPortraitSurface: { minHeight: 190, paddingVertical: spacing.sm, borderRadius: 18 }, tabletPortraitTop: { alignItems: 'flex-start' }, tabletPortraitIdentity: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, minWidth: 0 }, tabletPortraitCopy: { flex: 1, minWidth: 0 }, tabletPortraitGreeting: { color: colors.white, fontSize: 20, lineHeight: 24, fontWeight: '800', flexShrink: 1 }, tabletPortraitSubtitle: { color: colors.white, fontSize: 13, fontWeight: '800', marginTop: 2 }, tabletPortraitDateBand: { height: 38, alignItems: 'center' }, dateBand: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 5, elevation: 5, height: 38, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md, backgroundColor: '#78B82A' }, dateBandText: { color: colors.white, fontSize: 13, fontWeight: '900' }, centeredBrand: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 1 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, brandLeft: { flex: 1, alignItems: 'flex-start' },
  headerRight: { alignItems: 'flex-end', flexShrink: 0 },
  headerTools: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  greetingRow: { zIndex: 2, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: spacing.md }, phoneGreetingRow: { flexDirection: 'column', alignItems: 'flex-start' },
  greeting: { color: colors.white, fontSize: 25, fontWeight: '800', flexShrink: 1 }, subtitle: { color: colors.white, fontSize: 14, fontWeight: '800', marginTop: 5, textShadowColor: 'rgba(0, 0, 0, 0.35)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 }, details: { marginTop: 4, maxWidth: 275 }, detailText: { color: 'rgba(255, 255, 255, 0.88)', fontSize: 11, lineHeight: 15 }, compactDetails: { paddingVertical: 3, paddingHorizontal: 6, borderRadius: 6, backgroundColor: 'rgba(231, 248, 232, 0.92)' }, compactDetailText: { color: '#163A4B', fontWeight: '700' }, date: { color: colors.white, fontSize: 13, marginTop: 6 },
  hillBlue: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 18, backgroundColor: '#177C9E' },
  hillGreen: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 34, backgroundColor: '#78B82A' },
  detailsLine: { marginTop: 4, maxWidth: 300 }, detailLineText: { color: 'rgba(255, 255, 255, 0.88)', fontSize: 10, lineHeight: 14 }, compactDetailsLine: { paddingVertical: 5, paddingHorizontal: 7, borderRadius: 12, backgroundColor: '#E5F8F0', borderWidth: 1, borderColor: '#C8ECDC' }, compactDetailLineText: { color: '#163A4B', fontWeight: '700' },
});
