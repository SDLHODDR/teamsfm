import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AppHeader from '../components/AppHeader';
import KpiCard from '../components/KpiCard';
import SectionHeader from '../components/SectionHeader';
import { colors, spacing } from '../theme';

const moduleContent = {
  'tour-plans': {
    title: 'Tour Plans',
    subtitle: 'Review planned routes and scheduled field activity.',
    metrics: [['This month', '06', 'Plans created', 'blue'], ['Submitted', '04', 'Awaiting review', 'green'], ['Upcoming', '03', 'Next 7 days', 'blue']],
    section: 'Planned tour activity',
    rows: [['North zone coverage', '28 Nov 2026', 'Submitted'], ['Central market visits', '01 Dec 2026', 'Draft'], ['South zone coverage', '03 Dec 2026', 'Submitted']],
  },
  'day-plans': {
    title: 'Day Plans',
    subtitle: 'Coordinate today’s visits and field activities.',
    metrics: [['Today’s visits', '08', 'Planned activities', 'blue'], ['Completed', '05', 'Visits completed', 'green'], ['Remaining', '03', 'Open activities', 'blue']],
    section: 'Today’s activity plan',
    rows: [['Shree Retailers', '09:30 AM', 'Completed'], ['Metro Distributors', '11:45 AM', 'In progress'], ['Kumar Agencies', '03:00 PM', 'Planned']],
  },
  routes: {
    title: 'Routes & Customers',
    subtitle: 'Access assigned routes and customer details.',
    metrics: [['Assigned routes', '04', 'Active routes', 'blue'], ['Customers', '86', 'Route customers', 'green'], ['Due today', '12', 'Scheduled visits', 'blue']],
    section: 'Assigned routes',
    rows: [['North route · R-104', '24 customers', 'Active'], ['Central route · R-108', '18 customers', 'Active'], ['South route · R-112', '21 customers', 'Active']],
  },
  orders: {
    title: 'POB / SOB',
    subtitle: 'Review order and sales activity.',
    metrics: [['Open orders', '08', 'Awaiting review', 'blue'], ['This month', '24', 'Orders recorded', 'green'], ['Value', '₹1.8L', 'Mock order value', 'blue']],
    section: 'Recent order activity',
    rows: [['POB · Shree Retailers', '₹24,500', 'Submitted'], ['SOB · Metro Distributors', '₹18,200', 'Confirmed'], ['POB · Kumar Agencies', '₹12,750', 'Draft']],
  },
  'price-list': {
    title: 'Price List',
    subtitle: 'Review the latest product pricing for field visits.',
    metrics: [['Products', '128', 'Active products', 'blue'], ['Updated', 'Today', 'Latest price update', 'green'], ['Categories', '12', 'Available categories', 'blue']],
    section: 'Current price list',
    rows: [['Everyday essentials', '42 products', 'Updated'], ['Personal care', '36 products', 'Updated'], ['Home care', '50 products', 'Updated']],
  },
  reports: {
    title: 'Reports',
    subtitle: 'Review field performance and activity summaries.',
    metrics: [['Visits', '67%', 'Completion rate', 'blue'], ['Orders', '24', 'This month', 'green'], ['Coverage', '82%', 'Route coverage', 'blue']],
    section: 'Available reports',
    rows: [['Monthly performance', 'November 2026', 'Ready'], ['Daily activity', '28 Nov 2026', 'Ready'], ['Route coverage', 'November 2026', 'Ready']],
  },
};

export default function ModuleScreen({ moduleKey }) {
  const content = moduleContent[moduleKey] || moduleContent['day-plans'];

  return <View>
    <AppHeader title={content.title} subtitle={content.subtitle} />
    <View style={styles.notice}><Text style={styles.noticeTitle}>Demo data</Text><Text style={styles.noticeText}>Live module data will appear here once the approved API response is connected.</Text></View>
    <View style={styles.metrics}>{content.metrics.map(([label, value, detail, tone]) => <KpiCard key={label} label={label} value={value} detail={detail} tone={tone} />)}</View>
    <View style={styles.panel}><SectionHeader title={content.section} detail="Mock data" />{content.rows.map(([name, detail, status]) => <View key={name} style={styles.row}><View style={styles.rowMain}><Text style={styles.rowTitle}>{name}</Text><Text style={styles.rowDetail}>{detail}</Text></View><Text style={styles.status}>{status}</Text></View>)}</View>
  </View>;
}

const styles = StyleSheet.create({ notice: { backgroundColor: colors.navy, borderRadius: 14, padding: spacing.md, marginBottom: spacing.lg }, noticeTitle: { color: colors.green, fontWeight: '800', fontSize: 13 }, noticeText: { color: colors.white, fontSize: 13, lineHeight: 19, marginTop: 5 }, metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.lg }, panel: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: spacing.md }, row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, gap: spacing.md }, rowMain: { flex: 1 }, rowTitle: { color: colors.ink, fontSize: 14, fontWeight: '700' }, rowDetail: { color: colors.muted, fontSize: 12, marginTop: 4 }, status: { color: colors.green, fontSize: 12, fontWeight: '700' } });
