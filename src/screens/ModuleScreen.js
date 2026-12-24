import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AppHeader from '../components/AppHeader';
import KpiCard from '../components/KpiCard';
import SectionHeader from '../components/SectionHeader';
import PriceListScreen from './PriceListScreen';
import RouteListScreen from './RouteListScreen';
import RouteMapScreen from './RouteMapScreen';
import GpsTrackingScreen from './GpsTrackingScreen';
import { AspCampaignScreen, DelayedReportingScreen, ExpensesScreen, FieldWorkScreen, LeaveScreen, NonFieldActivityScreen, NonReportingScreen, OvdCampaignScreen, PobSobScreen, ReportsScreen, TourPlansScreen } from './OperationsScreen';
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
  expenses: {
    title: 'Expenses',
    subtitle: 'Submit and review daily expense claims.',
    metrics: [['This month', '0', 'Expense total', 'blue'], ['Pending', '0', 'Awaiting review', 'green'], ['Entries', '0', 'Submitted claims', 'blue']],
    section: 'Expense activity',
    rows: [['No expense entries yet', 'Add a daily expense from this module', 'Ready']],
  },
  'field-work': {
    title: 'Field Work',
    subtitle: "Start and record today's field activities.",
    metrics: [['Today', '0', 'Activities', 'blue'], ['Completed', '0', 'Visits completed', 'green'], ['Remaining', '0', 'Open activities', 'blue']],
    section: 'Field work activity',
    rows: [['No field work activity yet', 'Start from your assigned plan', 'Ready']],
  },
  'non-field-work': {
    title: 'Non-field Work',
    subtitle: 'Record approved non-field activities.',
    metrics: [['Today', '0', 'Activities', 'blue'], ['Completed', '0', 'Activities completed', 'green'], ['Pending', '0', 'Open activities', 'blue']],
    section: 'Non-field work activity',
    rows: [['No non-field work activity yet', 'Add an activity when reporting is available', 'Ready']],
  },
  'non-reporting': {
    title: 'Non-Reporting Activity',
    subtitle: 'Complete the activity for the selected non-reporting date.',
    metrics: [['Pending dates', '0', 'Dates requiring action', 'blue'], ['Completed', '0', 'Activities completed', 'green'], ['Status', 'Open', 'Current request', 'blue']],
    section: 'Non-reporting dates',
    rows: [['No date selected', 'Open a highlighted reporting date to continue', 'Pending']],
  },
  'asp-campaign': {
    title: 'ASP Sanjevani',
    subtitle: 'Review and manage your ASP campaign activity.',
    metrics: [['Campaigns', '0', 'Active campaigns', 'blue'], ['Orders', '0', 'Campaign orders', 'green'], ['Value', '₹0', 'Campaign value', 'blue']],
    section: 'Campaign activity',
    rows: [['No campaign activity yet', 'Campaign access is division based', 'Ready']],
  },
  leaves: {
    title: 'Leaves',
    subtitle: 'Apply for leave and review leave status.',
    metrics: [['Available', '0', 'Leave balance', 'blue'], ['Pending', '0', 'Requests in review', 'green'], ['Approved', '0', 'Approved requests', 'blue']],
    section: 'Leave requests',
    rows: [['No leave requests yet', 'Apply for leave when needed', 'Ready']],
  },
};

export default function ModuleScreen({ moduleKey }) {
  if (moduleKey === 'price-list') return <PriceListScreen />;
  if (moduleKey === 'routes') return <RouteListScreen />;
  if (moduleKey === 'route-map') return <RouteMapScreen />;
  if (moduleKey === 'gps-tracking') return <GpsTrackingScreen />;
  if (moduleKey === 'tour-plans') return <TourPlansScreen />;
  if (moduleKey === 'day-plans') return <FieldWorkScreen dayPlans />;
  if (moduleKey === 'field-work') return <FieldWorkScreen />;
  if (moduleKey === 'non-field-work') return <NonFieldActivityScreen />;
  if (moduleKey === 'non-reporting') return <NonReportingScreen />;
  if (moduleKey === 'delayed-reporting') return <DelayedReportingScreen />;
  if (moduleKey === 'expenses') return <ExpensesScreen />;
  if (moduleKey === 'leaves') return <LeaveScreen />;
  if (moduleKey === 'reports') return <ReportsScreen />;
  if (moduleKey === 'asp-campaign') return <AspCampaignScreen />;
  if (moduleKey === 'ovd-campaign') return <OvdCampaignScreen />;
  if (moduleKey === 'orders') return <PobSobScreen />;
  const content = moduleContent[moduleKey] || moduleContent['day-plans'];

  return <View>
    <AppHeader title={content.title} subtitle={content.subtitle} />
    <View style={styles.notice}><Text style={styles.noticeTitle}>Demo data</Text><Text style={styles.noticeText}>Live module data will appear here once the approved API response is connected.</Text></View>
    <View style={styles.metrics}>{content.metrics.map(([label, value, detail, tone]) => <KpiCard key={label} label={label} value={value} detail={detail} tone={tone} />)}</View>
    <View style={styles.panel}><SectionHeader title={content.section} detail="Mock data" />{content.rows.map(([name, detail, status]) => <View key={name} style={styles.row}><View style={styles.rowMain}><Text style={styles.rowTitle}>{name}</Text><Text style={styles.rowDetail}>{detail}</Text></View><Text style={styles.status}>{status}</Text></View>)}</View>
  </View>;
}

const styles = StyleSheet.create({ notice: { backgroundColor: colors.navy, borderRadius: 14, padding: spacing.md, marginBottom: spacing.lg }, noticeTitle: { color: colors.green, fontWeight: '800', fontSize: 13 }, noticeText: { color: colors.white, fontSize: 13, lineHeight: 19, marginTop: 5 }, metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.lg }, panel: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: spacing.md }, row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, gap: spacing.md }, rowMain: { flex: 1 }, rowTitle: { color: colors.ink, fontSize: 14, fontWeight: '700' }, rowDetail: { color: colors.muted, fontSize: 12, marginTop: 4 }, status: { color: colors.green, fontSize: 12, fontWeight: '700' } });
