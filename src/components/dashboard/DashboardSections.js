import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Animated, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import UiIcon from '../UiIcon';
import CustomerFormModal from './CustomerFormModal';
import { colors, spacing } from '../../theme';

const quickActions = [
  ['Tour Plan', 'Plan visits', 'calendar', 'tour-plans', '', 'teal'],
  ['Field Work', 'Start field work', 'location', 'field-work', 'reporting', 'blue'],
  ['Non-field Work', 'Log non-field work', 'layers', 'non-field-work', 'reporting', 'purple'],
  ['Expense', 'Submit expense', 'receipt', 'expenses', '', 'orange'],
];
const campaignActions = [
  ['Campaign', 'ASP Sanjevani', 'target', 'asp-campaign', '', 'yellow'],
  ['Campaign', '1226 OVD', 'target', 'ovd-campaign', '', 'yellow'],
];
const employeeActions = [['Leaves', 'Employee Services', 'calendar', 'leaves', '', 'navy']];
const reportActions = [['Reports', 'Monthly Reports', 'chart', 'reports', '', 'cyan']];

function campaignActionForEmployee(employee) {
  const divisions = Array.isArray(employee?.divisions) ? employee.divisions : [];
  const hasOvdDivision = divisions.some((division) => Number(division) === 11);
  return hasOvdDivision ? campaignActions[1] : campaignActions[0];
}

function amount(value) {
  const numeric = Number(value);
  return `₹${(Number.isFinite(numeric) ? numeric : 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function todayInIndia() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.filter(({ type }) => type !== 'literal').map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function ordersToDate(pobSob) {
  const today = todayInIndia();
  const days = (pobSob?.days || []).filter((day) => !day.is_future && String(day.date) <= today);
  return { pob: days.reduce((sum, day) => sum + Number(day.pob_total || 0), 0), sob: days.reduce((sum, day) => sum + Number(day.sob_total || 0), 0), total: days.reduce((sum, day) => sum + Number(day.total || 0), 0) };
}

function currentExpense(expenses, monthKey) { return (expenses?.months || []).find((month) => month.month === monthKey) || (expenses?.months || []).find((month) => month.is_current) || expenses?.months?.[0]; }
function monthVisits(tourPlan) { const today = todayInIndia(); return (tourPlan?.days || []).filter((day) => String(day.date) <= today).reduce((sum, day) => sum + Number(day.total_customer_count ?? day.customer_count ?? 0), 0); }

function routeLabel(tourPlan) {
  const route = tourPlan?.route || {};
  const dayPlan = tourPlan?.dayPlan || {};
  const routeId = route.route_id ?? dayPlan.route_id;
  const town = route.town || dayPlan.town;
  if (routeId === undefined && !town) return null;
  if (routeId === undefined) return `Route : ${town}`;
  return `Route No. ${routeId}${town ? ` : ${town}` : ''}`;
}

function weeklyPerformance(pobSob) {
  const today = todayInIndia();
  const weeks = new Map();
  (pobSob?.days || []).filter((day) => !day.is_future && String(day.date) <= today).forEach((day) => {
    const date = new Date(`${day.date}T00:00:00`);
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    const key = date.toISOString().slice(0, 10);
    const week = weeks.get(key) || { label: `W${weeks.size + 1}`, pob: 0, sob: 0 };
    week.pob += Number(day.pob_total || 0); week.sob += Number(day.sob_total || 0); weeks.set(key, week);
  });
  return [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-5).map(([, week]) => week);
}

function normalizeReportingStatus(status) {
  return String(status || '').trim().toLowerCase().replace(/[ -]+/g, '_');
}

function isVerifiedCustomer(customer) {
  const value = customer?.verified;
  if (value === true || value === 1) return true;
  return ['1', 'true', 'yes', 'y', 'verified'].includes(String(value || '').trim().toLowerCase());
}

function dayStatusIcon(dayPlan, routeId) {
  if (routeId != null) return 'location';
  const description = String(dayPlan?.activity_description || dayPlan?.activity || dayPlan?.remark || '').toLowerCase();
  if (description.includes('leave')) return 'user';
  if (description.includes('holiday') || description.includes('sunday') || description.includes('weekly off')) return 'calendar';
  if (description.includes('meeting')) return 'target';
  return 'calendar';
}

function reportingAlerts(dashboard) {
  if (!dashboard) return [];
  const alerts = [];
  const addAlert = (item, fallbackStatus) => {
    const row = item && typeof item === 'object' ? item : { day_date: item };
    const date = row.day_date || row.DAY_DATE || row.date_label || row.DATE_LABEL || row.date || row.report_date;
    if (!date) return;
    const status = normalizeReportingStatus(row.status || row.report_status || row.request_status || fallbackStatus);
    if (status) alerts.push({ date: String(date), status });
  };
  (dashboard.reporting_status || dashboard.reportingStatus || []).forEach((item) => addAlert(item, 'non_reported'));
  (dashboard.non_reporting_days || []).forEach((item) => addAlert(item, 'non_reported'));
  (dashboard.open_requests || []).forEach((item) => addAlert(item, 'delayed'));
  return alerts.filter((alert, index, values) => values.findIndex((item) => item.date === alert.date && item.status === alert.status) === index);
}

function isBlockingReportingStatus(status) {
  return !['rejected', 'reject'].includes(normalizeReportingStatus(status));
}

function isReportingActionDisabled(dashboard) {
  return !dashboard || reportingAlerts(dashboard).some((alert) => isBlockingReportingStatus(alert.status));
}

function legacySalesKpiTone(sales) {
  const achievement = Number(sales?.ytm_achievement);
  const growth = Number(sales?.ytm_growth);
  if (growth <= 0 || !Number.isFinite(growth)) return 'danger';
  if (achievement >= 100) return 'primary';
  if (achievement >= 95) return 'success';
  if (achievement >= 90) return 'warning';
  if (achievement >= 0) return 'gray';
  return 'danger';
}

function DashboardCardLoader({ label, compact = false }) {
  return <View style={[styles.cardLoader, compact && styles.compactCardLoader]}>
    <ActivityIndicator size="small" color={colors.blue} />
    <Text style={styles.cardLoaderText}>{label}</Text>
  </View>;
}

function MobileTourPlan({ phone, customers, route, routeId, onCustomerUpdated, types, selectedType, setSelectedType, statusFilter, toggleStatus, isVerifiedSelected, statusThumbTravel, showAll, setShowAll, filtered }) {
  const pageSize = phone ? 5 : 10;
  const [page, setPage] = useState(0);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const activePage = Math.min(page, pageCount - 1);
  const rows = showAll ? filtered : filtered.slice(activePage * pageSize, (activePage + 1) * pageSize);
  return <View style={[styles.panel, styles.tourPanel]}><View style={styles.panelTitleRow}><View style={styles.tourTitleCopy}><Text style={styles.panelTitle} numberOfLines={3}>Today&apos;s Tour Plan{route ? <Text>{'\n'}<Text style={styles.inlineRoute}>{route}</Text></Text> : null} <Text style={styles.smallCount}>({customers.length} Visits)</Text></Text></View><Pressable onPress={() => setShowAll((current) => !current)}><Text style={styles.link}>{showAll ? 'Show less' : 'View all →'}</Text></Pressable></View><View style={styles.tableHead}><Text style={styles.tableIndex}>#</Text><Text style={styles.tableCustomer}>Customer / Outlet</Text><Text style={styles.consentSwitchLabel}>Unverified</Text></View>{rows.length ? rows.map((customer, index) => <View key={customer.customer_id || customer.name || index} style={styles.phoneVisitRow}><Text style={styles.visitNumber}>{(showAll ? index : page * pageSize + index) + 1}</Text><View style={styles.visitMain}><Pressable disabled={routeId == null || customer.customer_id == null} onPress={() => setSelectedCustomer(customer)}><Text style={styles.visitName} numberOfLines={2}>{customer.name || 'Unnamed customer'}</Text></Pressable><Text style={styles.visitLocation} numberOfLines={1}>{customer.primary_phone || '—'}</Text><Text style={styles.phoneVisitType}>{customer.customer_type || 'Other'}</Text></View><View style={[styles.statusPill, styles.phoneStatusPill, styles.statusPending]}><View style={[styles.statusDot, styles.statusDotPending]} /><Text style={styles.statusText}>Unverified</Text></View></View>) : <Text style={styles.emptyState}>No unverified customers in this tour plan.</Text>}{!showAll && pageCount > 1 ? <View style={styles.tourPager}><Pressable disabled={page === 0} onPress={() => setPage((current) => Math.max(0, current - 1))} style={[styles.tourPagerButton, page === 0 && styles.tourPagerButtonDisabled]}><Text style={styles.tourPagerIcon}>‹</Text><Text style={styles.tourPagerText}>Previous</Text></Pressable><Text style={styles.tourPagerCount}>{page + 1} / {pageCount}</Text><Pressable disabled={page >= pageCount - 1} onPress={() => setPage((current) => Math.min(pageCount - 1, current + 1))} style={[styles.tourPagerButton, page >= pageCount - 1 && styles.tourPagerButtonDisabled]}><Text style={styles.tourPagerText}>Next</Text><Text style={styles.tourPagerIcon}>›</Text></Pressable></View> : null}<CustomerFormModal visible={Boolean(selectedCustomer)} routeId={routeId} customer={selectedCustomer} onClose={() => setSelectedCustomer(null)} onUpdated={onCustomerUpdated} /></View>;
}

export function TopCounts({ compact, phone, dashboard, tourPlan, pobSob, expenses, loading }) {
  if (loading) return <DashboardCardLoader compact={compact} label="Loading dashboard metrics…" />;
  const sales = dashboard?.sales || {};
  const salesTone = legacySalesKpiTone(sales);
  const customers = tourPlan?.customers || [];
  const verified = customers.filter(isVerifiedCustomer).length;
  const dayPlan = tourPlan?.dayPlan || {};
  const route = tourPlan?.route || {};
  const routeId = route.route_id ?? dayPlan.route_id;
  const routeName = route.town || dayPlan.town;
  const configuredVisits = Number(dayPlan.total_customer_count || (dayPlan.customer_counts || []).reduce((sum, item) => sum + Number(item.count || 0), 0));
  const plannedVisits = customers.length || configuredVisits || 0;
  const activityDescription = dayPlan.activity_description || dayPlan.activity || dayPlan.remark || 'No visits planned';
  const visitDetail = routeId != null
    ? `Route ${routeId}${routeName ? ` · ${routeName}` : ''} · ${verified} verified · ${Math.max(plannedVisits - verified, 0)} unverified`
    : 'No customer visits planned for today.';
  const visitValue = routeId != null ? String(plannedVisits) : activityDescription;
  const visitIcon = dayStatusIcon(dayPlan, routeId);
  const orders = ordersToDate(pobSob); const expense = currentExpense(expenses, pobSob?.month);
  const cards = [
    ['CY TGT', sales.cy_target ?? '0.00', 'green', 'target', '', salesTone], ['CY Sale', sales.cy_sale ?? '0.00', 'blue', 'cart', `${sales.ytm_achievement ?? 0}% YTM achievement`, salesTone], ['LY Sale', sales.ly_sale ?? '0.00', 'purple', 'chart', `${sales.ytm_growth ?? 0}% growth`, salesTone],
    ["Today's Visits", visitValue, 'green', visitIcon, visitDetail], ['POB/SOB', amount(orders.total), 'blue', 'cart', `POB ${amount(orders.pob)} · SOB ${amount(orders.sob)}`], ['Expenses', amount(expense?.total), 'purple', 'receipt', 'Current month to date'],
  ];
  const content = cards.map(([label, value, tone, icon, detail, iconTone]) => <View key={label} style={[styles.kpi, compact && styles.compactKpi, phone && styles.phoneKpi, styles[`kpi${tone}`]]}><View style={[styles.kpiIcon, styles[`icon${iconTone || tone}`]]}><UiIcon name={icon} color={colors.white} size={21} /></View><View style={styles.kpiCopy}><Text style={styles.kpiLabel} numberOfLines={2}>{label}</Text><Text style={styles.kpiValue} numberOfLines={1}>{value}</Text>{detail ? <Text style={styles.kpiDetail} numberOfLines={2}>{detail}</Text> : null}</View></View>);
  return compact ? <ScrollView style={[styles.kpiScroll, styles.kpiScrollSpacing]} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.kpiScroller} decelerationRate="fast">{content}</ScrollView> : <View style={styles.kpis}>{content}</View>;
}

export function TodayTourPlan({ compact, phone, tourPlan, loading, error, onCustomerUpdated }) {
  const customers = useMemo(() => (Array.isArray(tourPlan?.customers) ? tourPlan.customers : []), [tourPlan]);
  const types = useMemo(() => ['All', ...new Set(customers.map((customer) => String(customer.customer_type || 'Other').trim()).filter(Boolean))], [customers]);
  const [selectedType, setSelectedType] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [showAll, setShowAll] = useState(false);
  const [page, setPage] = useState(0);
  const [statusSwitchPosition] = useState(() => new Animated.Value(1));
  const filteredByType = selectedType === 'All' ? customers : customers.filter((customer) => String(customer.customer_type || 'Other').trim() === selectedType);
  const filtered = statusFilter === 'All' ? filteredByType : filteredByType.filter((customer) => isVerifiedCustomer(customer) === (statusFilter === 'Verified'));
  const pageSize = phone ? 5 : 10;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const rows = showAll ? filtered : filtered.slice(page * pageSize, (page + 1) * pageSize);
  void pageCount;
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const route = routeLabel(tourPlan);
  const routeId = tourPlan?.route?.route_id ?? tourPlan?.dayPlan?.route_id;
  const dayPlan = tourPlan?.dayPlan || {};
  const configuredVisits = Number(dayPlan.total_customer_count || (dayPlan.customer_counts || []).reduce((sum, item) => sum + Number(item.count || 0), 0));
  const activityDescription = dayPlan.activity_description || dayPlan.activity || dayPlan.remark || 'No customer visits planned';
  const isVisitDay = routeId != null || customers.length > 0 || configuredVisits > 0;
  function toggleStatus() {
    const nextStatus = statusFilter === 'All' ? 'Verified' : statusFilter === 'Verified' ? 'Unverified' : 'All';
    setPage(0);
    setShowAll(false);
    setStatusFilter(nextStatus);
    Animated.spring(statusSwitchPosition, { toValue: nextStatus === 'Verified' ? 1 : 0, tension: 145, friction: 18, useNativeDriver: true, isInteraction: false }).start();
  }
  const statusThumbTravel = statusSwitchPosition.interpolate({ inputRange: [0, 1], outputRange: [3, 55] });
  const isVerifiedSelected = statusFilter === 'Verified';
  if (loading) return <DashboardCardLoader label="Loading today’s tour plan…" />;
  if (error && !tourPlan) return <View style={[styles.panel, styles.tourPanel]}><Text style={styles.emptyState}>{error}</Text></View>;
  if (!isVisitDay) return <View style={[styles.panel, styles.tourPanel, styles.nonVisitPanel]}><View style={styles.nonVisitContent}><View style={styles.nonVisitIcon}><UiIcon name={dayStatusIcon(dayPlan, routeId)} color={colors.white} size={25} /></View><View style={styles.nonVisitCopy}><Text style={styles.nonVisitTitle}>{activityDescription}</Text><Text style={styles.nonVisitMessage}>No customer visits planned for today.</Text></View></View></View>;
  return <View style={[styles.panel, styles.tourPanel]}><View style={styles.panelTitleRow}><View style={styles.tourTitleCopy}><Text style={styles.panelTitle}>Today&apos;s Tour Plan</Text><Text style={styles.inlineRoute}>{route || 'Customer visits'} <Text style={styles.smallCount}>({customers.length} Visits)</Text></Text></View><Pressable onPress={() => setShowAll((value) => !value)}><Text style={styles.link}>{showAll ? 'Show less' : 'View all →'}</Text></Pressable></View><Text style={styles.filterLabel}>Customer type</Text><ScrollView style={styles.typeTabsScroll} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typeTabs}>{types.map((type) => <Pressable key={type} onPress={() => setSelectedType(type)} style={[styles.typeTab, selectedType === type && styles.typeTabActive]}><Text style={[styles.typeTabText, selectedType === type && styles.typeTabTextActive]}>{type}</Text></Pressable>)}</ScrollView><View style={styles.visitFilterRow}><Text style={styles.filterLabel}>Visit status</Text><Pressable accessibilityRole="switch" accessibilityLabel="Toggle verified or unverified customers" accessibilityState={{ checked: isVerifiedSelected }} onPress={toggleStatus} style={[styles.consentSwitch, isVerifiedSelected && styles.consentSwitchVerified]}><Text style={[styles.consentSwitchLabel, isVerifiedSelected ? styles.consentSwitchLabelLeft : styles.consentSwitchLabelRight]}>{isVerifiedSelected ? 'Unverified' : 'Verified'}</Text><Animated.View style={[styles.consentSwitchThumb, { transform: [{ translateX: statusThumbTravel }] }]} /></Pressable></View><View style={styles.tableHead}><Text style={styles.tableIndex}>#</Text><Text style={styles.tableCustomer}>Customer / Outlet</Text>{!phone ? <Text style={styles.tableType}>Type</Text> : null}<Text style={styles.tableStatus}>Status</Text></View>{rows.length ? rows.map((customer, index) => <View key={`${customer.customer_id || customer.name || 'customer'}-${index}`} style={[styles.visitRow, phone && styles.phoneVisitRow]}><Text style={styles.visitNumber}>{index + 1}</Text><View style={styles.visitMain}><Pressable disabled={routeId == null || customer.customer_id == null} onPress={() => setSelectedCustomer(customer)}><Text style={[styles.visitName, routeId != null && customer.customer_id != null && styles.visitNameLink]} numberOfLines={2}>{customer.name || 'Unnamed customer'}</Text></Pressable><Text style={styles.visitLocation} numberOfLines={1}>{customer.primary_phone || tourPlan?.route?.town || '—'}</Text>{phone ? <Text style={styles.phoneVisitType}>{customer.customer_type || 'Other'}</Text> : null}</View>{!phone ? <Text style={styles.visitType}>{customer.customer_type || 'Other'}</Text> : null}<View style={[styles.statusPill, phone && styles.phoneStatusPill, customer.verified ? styles.statusDone : styles.statusPending]}><View style={[styles.statusDot, customer.verified ? styles.statusDotDone : styles.statusDotPending]} /><Text style={styles.statusText} numberOfLines={2}>{customer.verified ? `Verified${customer.verified_on ? ` · ${customer.verified_on}` : ''}` : 'Unverified'}</Text></View></View>) : <Text style={styles.emptyState}>No {statusFilter.toLowerCase()} customers in this tour plan.</Text>}<CustomerFormModal visible={Boolean(selectedCustomer)} routeId={routeId} customer={selectedCustomer} onClose={() => setSelectedCustomer(null)} onUpdated={onCustomerUpdated} /></View>;
}

function ConsentProgress({ progress, verified, total }) {
  if (!total) return <View style={styles.noConsentVisits}><UiIcon name="calendar" color={colors.green} size={22} /><Text style={styles.noConsentVisitsText}>No customer visits planned for today.</Text></View>;
  return <View style={styles.consentProgress}><View style={styles.consentProgressHeader}><Text style={styles.consentProgressPercent}>{progress}%</Text><Text style={styles.consentProgressCount}>{verified} of {total} verified</Text></View><View style={styles.consentProgressTrack}><View style={[styles.consentProgressFill, { width: `${progress}%` }]} /></View><Text style={styles.consentProgressHint}>Customer consent coverage</Text></View>;
}

function MonthRow({ icon, label, value, detail, color = colors.blue }) { return <View style={styles.monthRow}><UiIcon name={icon} color={color} size={18} /><View style={styles.monthCopy}><Text style={styles.monthLabel}>{label}</Text><Text style={styles.monthDetail}>{detail}</Text></View><Text style={styles.monthValue}>{value}</Text></View>; }

export function Insights({ phone, tourPlan, pobSob, expenses, loading }) {
  const [selectedType, setSelectedType] = useState('POB');
  const [switchPosition] = useState(() => new Animated.Value(1));
  const customers = tourPlan?.customers || [];
  const verified = customers.filter(isVerifiedCustomer).length;
  const progress = customers.length ? Math.round((verified / customers.length) * 100) : 0;
  const orders = ordersToDate(pobSob);
  const expense = currentExpense(expenses, pobSob?.month);
  const weeks = weeklyPerformance(pobSob);
  const selectedColor = selectedType === 'POB' ? '#2D9CE5' : '#A978E8';
  const selectedTotal = selectedType === 'POB' ? orders.pob : orders.sob;
  const maxWeekly = Math.max(1, ...weeks.map((week) => week[selectedType.toLowerCase()]));
  const isPobSelected = selectedType === 'POB';
  function toggleType() {
    const nextIsPob = !isPobSelected;
    setSelectedType(nextIsPob ? 'POB' : 'SOB');
    Animated.spring(switchPosition, { toValue: nextIsPob ? 1 : 0, tension: 145, friction: 18, useNativeDriver: true, isInteraction: false }).start();
  }
  const thumbTravel = switchPosition.interpolate({ inputRange: [0, 1], outputRange: [4, 48] });
  if (loading) return <DashboardCardLoader label="Loading insights…" />;
  return <View style={styles.insights}><View style={[styles.panel, styles.salesPanel, phone && styles.phoneSalesPanel]}><View style={[styles.salesCopy, phone && styles.phoneSalesCopy]}><Text style={styles.panelTitle}>Sales Performance <Text style={styles.smallCount}>(POB/SOB - current weeks)</Text></Text><View style={styles.performanceAmountRow}><View style={[styles.salesValueBox, phone && styles.phoneSalesValueBox]}><Text style={[styles.salesValue, { color: selectedColor }]}>{amount(selectedTotal)}</Text></View><View style={styles.performanceControl}><Pressable accessibilityRole="switch" accessibilityLabel="Toggle POB or SOB sales" accessibilityState={{ checked: isPobSelected }} onPress={toggleType} style={[styles.performanceSwitch, isPobSelected && styles.performanceSwitchPob]}><Text style={[styles.performanceSwitchLabel, !isPobSelected ? styles.performanceSwitchLabelRight : styles.performanceSwitchLabelLeft]}>{isPobSelected ? 'SOB' : 'POB'}</Text><Animated.View style={[styles.performanceThumb, { transform: [{ translateX: thumbTravel }] }]} /></Pressable></View></View><Text style={[styles.salesDetail, { color: selectedColor }]}>{selectedType} · current month-to-date total</Text></View><View style={[styles.bars, phone && styles.phoneBars]}>{weeks.length ? weeks.map((week) => <View key={week.label} style={styles.barColumn}><View style={styles.barPair}><View style={[styles.bar, { backgroundColor: selectedColor, height: Math.max(4, (week[selectedType.toLowerCase()] / maxWeekly) * 62) }]} /></View><Text style={styles.barLabel}>{week.label}</Text></View>) : <Text style={styles.emptyState}>No order trend available.</Text>}</View></View><View style={styles.legend}><View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: selectedColor }]} /><Text style={[styles.legendText, { color: selectedColor }]}>{selectedType}</Text></View><Text style={styles.legendHint}>Move switch to compare</Text></View><View style={[styles.insightRow, phone && styles.phoneInsightRow]}><View style={[styles.panel, styles.progressPanel, phone && styles.phoneInsightPanel]}><Text style={styles.panelTitle}>Customer Consents</Text><View style={styles.progressBody}><View style={styles.ring}><Text style={styles.ringText}>{progress}%</Text></View><Text style={styles.progressText}>{verified} of {customers.length || 0}{`\n`}customers{`\n`}verified</Text></View></View><View style={[styles.panel, styles.monthPanel, phone && styles.phoneInsightPanel]}><Text style={styles.panelTitle}>This Month</Text><MonthRow icon="cart" label="Orders" value={amount(orders.total)} detail={`POB ${amount(orders.pob)} · SOB ${amount(orders.sob)}`} /><MonthRow icon="receipt" label="Expenses" value={amount(expense?.total)} color="#A978E8" detail="Selected month total" /><MonthRow icon="location" label="Visits" value={String(monthVisits(tourPlan) || customers.length)} color="#22B59D" detail="Selected month total" /></View></View></View>;
}

export function InsightsModern({ phone, tourPlan, pobSob, expenses, loading }) {
  const customers = tourPlan?.customers || [];
  const verified = customers.filter(isVerifiedCustomer).length;
  const progress = customers.length ? Math.round((verified / customers.length) * 100) : 0;
  return <View><Insights phone={phone} tourPlan={tourPlan} pobSob={pobSob} expenses={expenses} loading={loading} /><View style={[styles.panel, styles.modernConsentPanel, phone && styles.phoneInsightPanel]}><View style={styles.modernConsentHeader}><View><Text style={styles.panelTitle}>Customer Consents</Text><Text style={styles.modernConsentSubtitle}>Today&apos;s tour plan verification</Text></View><UiIcon name="target" color={colors.green} size={22} /></View><ConsentProgress progress={progress} verified={verified} total={customers.length} /></View></View>;
}

function ActionSection({ title, actions, setActiveRoute, compact, phone, dashboard }) {
  const reportingDisabled = isReportingActionDisabled(dashboard);
  return <View><View style={styles.panelTitleRow}><Text style={styles.sectionTitle}>{title}</Text></View><View style={[styles.actions, compact && styles.compactActions]}>{actions.map(([actionTitle, detail, icon, route, behavior, tone = 'blue']) => {
    const disabled = behavior === 'reporting' && reportingDisabled;
    return <Pressable key={route} accessibilityRole="button" accessibilityLabel={actionTitle} accessibilityState={{ disabled }} disabled={disabled} onPress={() => setActiveRoute(route)} style={[styles.actionCard, compact && styles.phoneActionCard, styles[`actionCard${tone}`], disabled && styles.disabledAction]}><View style={[styles.actionIcon, compact && styles.phoneActionIcon, styles[`actionIcon${tone}`], disabled && styles.disabledActionIcon]}><UiIcon name={icon} color={disabled ? colors.muted : colors.white} size={20} /></View><View style={compact && styles.phoneActionCopy}><Text style={[styles.actionTitle, compact && styles.phoneActionTitle, disabled && styles.disabledActionText]}>{actionTitle}</Text><Text style={[styles.actionDetail, compact && styles.phoneActionDetail, disabled && styles.disabledActionText]}>{disabled ? 'Unavailable today' : detail}</Text></View></Pressable>;
  })}</View></View>;
}

export function QuickActions({ setActiveRoute, compact, phone, dashboard }) {
  return <View style={styles.actionSections}><ActionSection title="Quick Actions" actions={quickActions} setActiveRoute={setActiveRoute} compact={compact} phone={phone} dashboard={dashboard} /></View>;
}

function reportingCardText(status) {
  const key = normalizeReportingStatus(status);
  if (key === 'delayed') return 'Delayed Reporting';
  if (key === 'rejected' || key === 'reject') return 'Rejected';
  return 'Non-Reporting';
}

export function ReportingStatus({ dashboard, loading, setActiveRoute }) {
  if (loading) return <DashboardCardLoader label="Loading reporting status…" />;
  const alerts = reportingAlerts(dashboard);
  if (!dashboard) return <View style={[styles.reportingPanel, styles.reportingUnavailable]}><Text style={styles.reportingTitle}>Reporting Status</Text><Text style={styles.reportingMessage}>Reporting status is unavailable. Field Work and Non-field Work are disabled until it is loaded.</Text></View>;
  if (!alerts.length) return null;
  return <View style={styles.reportingPanel}><View style={styles.reportingHeader}><View><Text style={styles.reportingTitle}>Reporting Status</Text><Text style={styles.reportingMessage}>Complete the pending reporting activity to unlock Field Work.</Text></View><Text style={styles.reportingCount}>{alerts.length} date{alerts.length === 1 ? '' : 's'}</Text></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.reportingCards}>{alerts.map((alert) => { const blocked = isBlockingReportingStatus(alert.status); return <Pressable key={`${alert.status}-${alert.date}`} accessibilityRole="button" accessibilityLabel={`${reportingCardText(alert.status)} ${alert.date}`} onPress={() => setActiveRoute(blocked && normalizeReportingStatus(alert.status) === 'non_reported' ? 'non-reporting' : 'field-work')} style={[styles.reportingCard, blocked ? styles.reportingCardBlocked : styles.reportingCardRejected]}><Text style={[styles.reportingCardTitle, blocked ? styles.reportingBlockedText : styles.reportingRejectedText]}>{reportingCardText(alert.status)}</Text><View style={styles.reportingDateBox}><Text style={styles.reportingDate}>{alert.date}</Text></View></Pressable>; })}</ScrollView></View>;
}

export function DashboardAdditionalActions({ setActiveRoute, compact, dashboard, employee }) {
  const additionalActions = [campaignActionForEmployee(employee), employeeActions[0], reportActions[0]];
  const cards = additionalActions.map(([title, detail, icon, route, behavior, tone = 'blue']) => {
    const disabled = behavior === 'reporting' && isReportingActionDisabled(dashboard);
    return <Pressable key={route} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled }} disabled={disabled} onPress={() => setActiveRoute(route)} style={[styles.actionCard, styles.additionalAction, styles.moreAction, compact && styles.phoneActionCard, styles[`actionCard${tone}`], disabled && styles.disabledAction]}><View style={[styles.actionIcon, compact && styles.phoneActionIcon, styles[`actionIcon${tone}`], disabled && styles.disabledActionIcon]}><UiIcon name={icon} color={disabled ? colors.muted : colors.white} size={20} /></View><View style={compact && styles.phoneActionCopy}><Text style={[styles.actionTitle, compact && styles.phoneActionTitle, disabled && styles.disabledActionText]}>{title}</Text><Text style={[styles.actionDetail, compact && styles.phoneActionDetail, disabled && styles.disabledActionText]}>{disabled ? 'Unavailable today' : detail}</Text></View></Pressable>;
  });
  return <View style={styles.actionSections}><View style={styles.panelTitleRow}><Text style={styles.sectionTitle}>More</Text></View>{compact ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.additionalActionsScroll}>{cards}</ScrollView> : <View style={styles.additionalActions}>{cards}</View>}</View>;
}

export function Leaderboard({ data, compact, scope, period, onScopeChange, onPeriodChange, apiBaseUrl }) {
  const rows = data?.rows || [];
  const [showAll, setShowAll] = useState(false);
  const visibleRows = showAll ? rows : rows.slice(0, 3);
  if (!data || data.loading || data.error || !rows.length) return null;
  const topRows = rows.slice(0, 3);
  const bestAchievement = Math.max(...rows.map((row) => Number(row.achievement) || 0));
  const bestGrowth = Math.max(...rows.map((row) => Number(row.growth) || 0));
  void topRows;
  void bestAchievement;
  void bestGrowth;
  return <View style={[styles.panel, styles.leaderboardPanel]}>
    <View style={styles.panelTitleRow}><View><Text style={styles.panelTitle}>Leaderboard</Text><Text style={styles.leaderboardHint}>{period === 'monthly' ? 'Current month' : period === 'quarterly' ? 'Current quarter' : 'Current financial year'} · sales achievement</Text></View>{rows.length > 3 ? <Pressable onPress={() => setShowAll((value) => !value)}><Text style={styles.link}>{showAll ? 'Top 3' : 'View all'}</Text></Pressable> : <Text style={styles.link}>Top {rows.length}</Text>}</View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typeTabs}>{[['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['yearly', 'Yearly']].map(([item, label]) => <Pressable key={item} onPress={() => { setShowAll(false); onPeriodChange(item); }} style={[styles.typeTab, period === item && styles.typeTabActive]}><Text style={[styles.typeTabText, period === item && styles.typeTabTextActive]}>{label}</Text></Pressable>)}</ScrollView>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typeTabs}>{[['geo', 'GEO'], ['hq', 'HQ'], ['division', 'Division']].map(([item, label]) => <Pressable key={item} onPress={() => { setShowAll(false); onScopeChange(item); }} style={[styles.typeTab, scope === item && styles.typeTabActive]}><Text style={[styles.typeTabText, scope === item && styles.typeTabTextActive]}>{label}</Text></Pressable>)}</ScrollView>
    {rows.length ? <ScrollView horizontal={compact && !showAll} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.leaderboardRows}>{visibleRows.map((row, index) => <View key={`${String(row.id || 'rank')}-${String(row.rank || index)}-${index}`} style={[styles.leaderboardRow, !showAll && styles.leaderboardTopRow]}><View style={styles.rankBadge}><Text style={styles.rankText}>{row.rank}</Text></View><View style={styles.leaderboardCopy}><Text style={styles.leaderboardName} numberOfLines={1}>{row.name}</Text><Text style={styles.leaderboardDetail}>{Number(row.sale || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })} · {row.achievement}% achievement</Text></View><Text style={styles.leaderboardGrowth}>{row.growth >= 0 ? '+' : ''}{row.growth}%</Text></View>)}</ScrollView> : <View><Text style={styles.emptyState}>{data?.loading ? 'Loading leaderboard…' : data?.error ? 'Leaderboard request failed: ' + data.errorMessage : 'No leaderboard data available for this scope.'}</Text>{data?.error ? <Text style={styles.apiTarget}>API: {apiBaseUrl}</Text> : null}</View>}
  </View>;
}

// Add the remaining company IDs here when the business confirms them.
const CYCLE_COMPANY_IDS = ['SDL Nepal', 'SHL'];
const leaderboardYear = new Date().getFullYear();
const financialYearStart = new Date().getMonth() >= 3 ? leaderboardYear : leaderboardYear - 1;
const financialMonths = [['04', 'Apr'], ['05', 'May'], ['06', 'Jun'], ['07', 'Jul'], ['08', 'Aug'], ['09', 'Sep'], ['10', 'Oct'], ['11', 'Nov'], ['12', 'Dec'], ['01', 'Jan'], ['02', 'Feb'], ['03', 'Mar']];
const leaderboardPeriods = {
  monthly: financialMonths.map(([month, label]) => [`${Number(month) >= 4 ? financialYearStart : financialYearStart + 1}-${month}`, label]),
  cycle: [['C1', 'CY1 · Apr-May'], ['C2', 'CY2 · Jun-Jul'], ['C3', 'CY3 · Aug-Sep'], ['C4', 'CY4 · Oct-Nov'], ['C5', 'CY5 · Dec-Jan'], ['C6', 'CY6 · Feb-Mar']].map(([cycle, label]) => [`${financialYearStart}-${cycle}`, label]),
  quarterly: [1, 2, 3, 4].map((quarter) => [`${leaderboardYear}-Q${quarter}`, `${quarter}${quarter === 1 ? 'st' : quarter === 2 ? 'nd' : quarter === 3 ? 'rd' : 'th'}`]),
  yearly: [leaderboardYear - 2, leaderboardYear - 1, leaderboardYear].map((year) => [String(year), `F${String(year + 1).slice(-2)}`]),
};

function normalizedCompanyValue(value) { return String(value ?? '').trim().toLowerCase().replace(/[ _-]+/g, ' '); }
function employeeUsesQuarterly(employee) {
  const companyValues = [employee?.company_id, employee?.companyId, employee?.company_code, employee?.company_name, employee?.company];
  const allowed = CYCLE_COMPANY_IDS.map(normalizedCompanyValue);
  return companyValues.some((value) => allowed.includes(normalizedCompanyValue(value)));
}

function firstPresent(source, keys) {
  for (const key of keys) {
    if (source?.[key] !== undefined && source?.[key] !== null && String(source[key]).trim() !== '') return source[key];
  }
  return null;
}

function personalLeaderboardStats(data) {
  const personal = data?.me || {};
  return {
    rank: firstPresent(personal, ['rank']) ?? '—',
    achievement: firstPresent(personal, ['achievement']) ?? '—',
    sale: firstPresent(personal, ['sale']) ?? '—',
  };
}

function formatLeaderboardSales(value) {
  if (value === '—') return value;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return String(value);
  if (Math.abs(numeric) >= 10000000) return `${(numeric / 10000000).toFixed(2).replace(/\.00$/, '')} cr`;
  return numeric.toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

function uniqueLeaderboardRows(rows) {
  const seen = new Set();
  return rows.filter((row) => {
    const key = [row.id, row.name, row.sale, row.target, row.achievement, row.growth].map((value) => String(value ?? '')).join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function LeaderboardFilterControls({ supportsQuarterly, scope, activePeriod, periods, periodValue, onScopeChange, onPeriodChange, onPeriodValueChange }) {
  return <><View style={styles.filterRow}><View style={styles.filterGroup}><Text style={styles.filterLabel}>Duration</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterOptions}>{[['monthly', 'Monthly'], ...(supportsQuarterly ? [['quarterly', 'Quarterly']] : [['cycle', 'Cyclewise']]), ['yearly', 'Yearly']].map(([item, label]) => <Pressable key={item} onPress={() => onPeriodChange(item)} style={[styles.filterOption, activePeriod === item && styles.filterOptionActive]}><Text style={[styles.filterOptionText, activePeriod === item && styles.filterOptionTextActive]}>{label}</Text></Pressable>)}</ScrollView></View><View style={styles.filterGroup}><Text style={styles.filterLabel}>Leaderboard by</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterOptions}>{[['geo', 'GEO'], ['division', 'Division']].map(([item, label]) => <Pressable key={item} onPress={() => onScopeChange(item)} style={[styles.filterOption, scope === item && styles.filterOptionActive]}><Text style={[styles.filterOptionText, scope === item && styles.filterOptionTextActive]}>{label}</Text></Pressable>)}</ScrollView></View></View><View style={styles.periodFilter}><Text style={styles.filterLabel}>{activePeriod === 'monthly' ? 'Month' : activePeriod === 'cycle' ? 'Cyclewise' : activePeriod === 'quarterly' ? 'Quarter' : 'Financial Year'}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterOptions}>{periods.map(([value, label]) => <Pressable key={value} onPress={() => onPeriodValueChange(value)} style={[styles.filterOption, periodValue === value && styles.filterOptionActive]}><Text style={[styles.filterOptionText, periodValue === value && styles.filterOptionTextActive]}>{label}</Text></Pressable>)}</ScrollView></View></>;
}

function LeaderboardEmptyState({ message }) {
  return <><Text style={styles.leaderboardStatus}>{message}</Text><View style={styles.leaderboardStats}><View style={styles.leaderboardStat}><Text style={styles.leaderboardStatValue}>—</Text><Text style={styles.leaderboardStatLabel}>Rank</Text></View><View style={styles.leaderboardStat}><Text style={styles.leaderboardStatValue}>—</Text><Text style={styles.leaderboardStatLabel}>Achievement</Text></View><View style={styles.leaderboardStat}><Text style={styles.leaderboardStatValue}>—</Text><Text style={styles.leaderboardStatLabel}>Sales</Text></View></View></>;
}

export function LeaderboardV2({ data, compact, scope, period, periodValue, employee, dashboard, onScopeChange, onPeriodChange, onPeriodValueChange }) {
  const [showAll, setShowAll] = useState(false);
  const usesQuarterly = employeeUsesQuarterly(employee);
  const availablePeriods = usesQuarterly ? ['monthly', 'quarterly', 'yearly'] : ['monthly', 'cycle', 'yearly'];
  const activePeriod = availablePeriods.includes(period) ? period : 'monthly';
  const periods = leaderboardPeriods[activePeriod] || leaderboardPeriods.yearly;
  if (!data || data.loading || data.error) return <View style={[styles.panel, styles.leaderboardPanel, styles.leaderboardModern]}><View style={styles.panelTitleRow}><Text style={styles.panelTitle}>Leaderboard</Text><Text style={styles.link}>{data?.loading ? 'Loading…' : 'No data'}</Text></View><LeaderboardFilterControls supportsQuarterly={usesQuarterly} scope={scope} activePeriod={activePeriod} periods={periods} periodValue={periodValue} onScopeChange={onScopeChange} onPeriodChange={onPeriodChange} onPeriodValueChange={onPeriodValueChange} /><LeaderboardEmptyState message={data?.loading ? 'Loading leaderboard results…' : 'No leaderboard results for the selected filters.'} /></View>;
  const rows = uniqueLeaderboardRows(data?.rows || []).map((row, index) => ({ ...row, rank: index + 1 }));
  const hasRankedResults = rows.some((row) => [row.sale, row.target, row.achievement, row.growth].some((value) => Number(value) > 0));
  if (!hasRankedResults) return <View style={[styles.panel, styles.leaderboardPanel, styles.leaderboardModern]}><View style={styles.panelTitleRow}><Text style={styles.panelTitle}>Leaderboard</Text><Text style={styles.link}>No data</Text></View><LeaderboardFilterControls supportsQuarterly={usesQuarterly} scope={scope} activePeriod={activePeriod} periods={periods} periodValue={periodValue} onScopeChange={onScopeChange} onPeriodChange={onPeriodChange} onPeriodValueChange={onPeriodValueChange} /><LeaderboardEmptyState message="No leaderboard results for the selected filters." /></View>;
  if (!data) return null;
  const topRows = rows.slice(0, 3);
  const visibleRows = showAll ? rows : topRows;
  const podiumRows = topRows.length === 3 ? [topRows[1], topRows[0], topRows[2]] : topRows;
  const personalStats = personalLeaderboardStats(data);
  const scopeTitle = scope === 'geo' ? 'GEO ID' : scope === 'hq' ? 'HQ ID' : 'Division ID';
  return <View style={[styles.panel, styles.leaderboardPanel, styles.leaderboardModern]}>
    <View style={styles.panelTitleRow}><View><Text style={styles.panelTitle}>Leaderboard</Text><Text style={styles.leaderboardHint}>{period === 'monthly' ? 'Current month' : period === 'quarterly' ? 'Current quarter' : 'Current financial year'} · sales achievement</Text></View>{rows.length > 3 ? <Pressable onPress={() => setShowAll((value) => !value)}><Text style={styles.link}>{showAll ? 'Top 3' : 'View all'}</Text></Pressable> : null}</View>
    <View style={styles.filterRow}><View style={styles.filterGroup}><Text style={styles.filterLabel}>Duration</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterOptions}>{[['monthly', 'Monthly'], ...(usesQuarterly ? [['quarterly', 'Quarterly']] : [['cycle', 'Cyclewise']]), ['yearly', 'Yearly']].map(([item, label]) => <Pressable key={item} onPress={() => { setShowAll(false); onPeriodChange(item); }} style={[styles.filterOption, activePeriod === item && styles.filterOptionActive]}><Text style={[styles.filterOptionText, activePeriod === item && styles.filterOptionTextActive]}>{label}</Text></Pressable>)}</ScrollView></View><View style={styles.filterGroup}><Text style={styles.filterLabel}>Leaderboard by</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterOptions}>{[['geo', 'GEO'], ['division', 'Division']].map(([item, label]) => <Pressable key={item} onPress={() => { setShowAll(false); onScopeChange(item); }} style={[styles.filterOption, scope === item && styles.filterOptionActive]}><Text style={[styles.filterOptionText, scope === item && styles.filterOptionTextActive]}>{label}</Text></Pressable>)}</ScrollView></View></View><View style={styles.periodFilter}><Text style={styles.filterLabel}>{activePeriod === 'monthly' ? 'Month' : activePeriod === 'cycle' ? 'Cyclewise' : activePeriod === 'quarterly' ? 'Quarter' : 'Financial Year'}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterOptions}>{periods.map(([value, label]) => <Pressable key={value} onPress={() => { setShowAll(false); onPeriodValueChange(value); }} style={[styles.filterOption, periodValue === value && styles.filterOptionActive]}><Text style={[styles.filterOptionText, periodValue === value && styles.filterOptionTextActive]}>{label}</Text></Pressable>)}</ScrollView></View>
    {data.loading ? <Text style={styles.leaderboardStatus}>Loading leaderboard results…</Text> : data.error ? <Text style={styles.leaderboardStatus}>Unable to load this leaderboard. Try another filter.</Text> : !rows.length ? <Text style={styles.leaderboardStatus}>No results available for this selection.</Text> : null}
    <View style={styles.leaderboardStats}><View style={styles.leaderboardStat}><Text style={styles.leaderboardStatValue}>{personalStats.rank}</Text><Text style={styles.leaderboardStatLabel}>Rank</Text></View><View style={styles.leaderboardStat}><Text style={styles.leaderboardStatValue}>{personalStats.achievement === '—' ? '—' : `${personalStats.achievement}%`}</Text><Text style={styles.leaderboardStatLabel}>Achievement</Text></View><View style={styles.leaderboardStat}><Text style={styles.leaderboardStatValue}>{formatLeaderboardSales(personalStats.sale)}</Text><Text style={styles.leaderboardStatLabel}>Sales</Text></View></View>
    <Text style={styles.leaderboardSectionTitle}>Top performers</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.leaderboardPodium}>{podiumRows.map((row, index) => <View key={`${String(row.id || 'rank')}-${String(row.rank || index)}-${index}`} style={[styles.performerCard, Number(row.rank) === 1 && styles.performerCardWinner, Number(row.rank) === 2 && styles.performerCardSecond, Number(row.rank) === 3 && styles.performerCardThird]}><View style={styles.performerHeader}><View style={[styles.performerRankBadge, Number(row.rank) === 1 && styles.performerRankBadgeWinner, Number(row.rank) === 2 && styles.performerRankBadgeSecond, Number(row.rank) === 3 && styles.performerRankBadgeThird]}><Text style={styles.performerRankText}>{Number(row.rank) === 1 ? '1st Rank' : Number(row.rank) === 2 ? '2nd Rank' : '3rd Rank'}</Text></View><Text style={[styles.performerTrophy, Number(row.rank) === 1 && styles.trophyGold, Number(row.rank) === 2 && styles.trophySilver, Number(row.rank) === 3 && styles.trophyBronze]}>🏆</Text></View><Text style={styles.performerScope}>{scopeTitle}: {String(row.id ?? '—')}</Text><Text style={styles.performerName} numberOfLines={2}>{row.name}</Text><Text style={styles.performerSale}>₹{Number(row.sale || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</Text><Text style={styles.performerAchievement}>{row.achievement}% achievement</Text></View>)}</ScrollView>
    {showAll ? <View style={styles.leaderboardList}>{visibleRows.map((row, index) => <View key={`${String(row.id || 'rank')}-${String(row.rank || index)}-${index}`} style={styles.leaderboardRow}><View style={styles.rankBadge}><Text style={styles.rankText}>{row.rank}</Text></View><View style={styles.leaderboardCopy}><Text style={styles.leaderboardName} numberOfLines={1}>{row.name}</Text><Text style={styles.leaderboardDetail}>{Number(row.sale || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })} · target {Number(row.target || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</Text></View><Text style={styles.leaderboardGrowth}>{row.growth >= 0 ? '+' : ''}{row.growth}%</Text></View>)}</View> : null}
  </View>;
}

export function DashboardStatus({ signOut, compact }) {
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const year = new Date().getFullYear();
  const openLegalLink = (url) => Linking.openURL(url).catch(() => null);
  return <View style={[styles.dashboardFooter, compact && styles.compactFooter]}>
        <View style={styles.footerMeta}><Text style={styles.footerText}>Last updated: {time}</Text>{!compact ? <Pressable onPress={signOut}><Text style={styles.logout}>Logout</Text></Pressable> : null}</View>
    <Text style={styles.footerCopyright}>© {year} Shree Dhootapapeshwar Limited</Text>
    <View style={styles.legalLinks}><Pressable accessibilityRole="link" onPress={() => openLegalLink('https://www.sdlindia.com/privacy-policy')}><Text style={styles.legalLink}>Privacy Policy</Text></Pressable><Text style={styles.legalSeparator}>·</Text><Pressable accessibilityRole="link" onPress={() => openLegalLink('https://www.sdlindia.com/terms-and-conditions')}><Text style={styles.legalLink}>Terms and Conditions</Text></Pressable></View>
  </View>;
}

export function DashboardStatusModern({ signOut, compact }) {
  const [legalDocument, setLegalDocument] = useState(null);
  const updatedAt = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  const title = legalDocument === 'privacy' ? 'TeamSFM Privacy Policy' : 'TeamSFM Terms and Conditions';
  return <><View style={[styles.dashboardFooter, compact && styles.compactFooter]}><View style={styles.footerMeta}><Text style={styles.footerText}>Last App updated: {updatedAt}</Text>{!compact ? <Pressable onPress={signOut}><Text style={styles.logout}>Logout</Text></Pressable> : null}</View><Text style={styles.footerCopyright}>© {new Date().getFullYear()} Shree Dhootapapeshwar Limited</Text><View style={styles.legalLinks}><Pressable accessibilityRole="button" onPress={() => setLegalDocument('privacy')}><Text style={styles.legalLink}>Privacy Policy</Text></Pressable><Text style={styles.legalSeparator}>·</Text><Pressable accessibilityRole="button" onPress={() => setLegalDocument('terms')}><Text style={styles.legalLink}>Terms and Conditions</Text></Pressable></View></View><Modal visible={Boolean(legalDocument)} transparent animationType="fade" onRequestClose={() => setLegalDocument(null)}><View style={styles.legalOverlay}><Pressable style={styles.legalBackdrop} onPress={() => setLegalDocument(null)} /><View style={styles.legalModal}><View style={styles.legalModalHeader}><Text style={styles.legalModalTitle}>{title}</Text><Pressable accessibilityLabel="Close legal document" onPress={() => setLegalDocument(null)}><Text style={styles.legalClose}>×</Text></Pressable></View><ScrollView showsVerticalScrollIndicator={false}><Text style={styles.legalModalText}>{legalDocument === 'privacy' ? 'TeamSFM respects your privacy. Information collected in the application is used only to authenticate employees, support field operations, record customer consent, and improve service reliability. Access is limited to authorised users and business purposes.' : 'TeamSFM is provided for authorised field-sales operations. Use the application only with your assigned employee account, keep customer information accurate, obtain consent before registering customer details, and protect all credentials and business data.'}</Text></ScrollView></View></View></Modal></>;
}

const styles = StyleSheet.create({
  cardLoader: { minHeight: 120, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.md, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 16 },
  compactCardLoader: { minHeight: 92, marginBottom: spacing.md },
  cardLoaderText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  leaderboardModern: { borderColor: '#B9DDE4', backgroundColor: '#FBFEFF' },
  leaderboardStats: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  leaderboardStat: { flex: 1, padding: spacing.sm, borderRadius: 10, backgroundColor: '#EAF7F8', borderWidth: 1, borderColor: '#D4ECEF' },
  leaderboardStatValue: { color: colors.navy, fontSize: 15, fontWeight: '900' },
  leaderboardStatLabel: { color: colors.muted, fontSize: 10, marginTop: 2 },
  leaderboardSectionTitle: { color: colors.navy, fontSize: 14, fontWeight: '900', marginTop: spacing.md, marginBottom: spacing.sm },
  filterGroup: { flex: 1, minWidth: 0, marginTop: spacing.sm },
  periodFilter: { marginTop: spacing.sm },
  filterRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  filterLabel: { color: colors.navy, fontSize: 11, fontWeight: '900', marginBottom: 5 },
  filterOptions: { gap: 6, paddingRight: spacing.sm },
  filterOption: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#F1F4F5', borderWidth: 1, borderColor: '#E2E8EA' },
  filterOptionActive: { backgroundColor: '#E5F8F0', borderColor: '#8FDCC8' },
  filterOptionText: { color: '#19343D', fontSize: 11, fontWeight: '800' },
  filterOptionTextActive: { color: '#0F6B54' },
  leaderboardPodium: { flexGrow: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', gap: spacing.sm, paddingTop: spacing.sm, paddingRight: spacing.sm },
  performerCard: { width: 150, minHeight: 128, padding: spacing.sm, borderRadius: 14, backgroundColor: '#F2F6FA', borderWidth: 1, borderColor: '#DDE7ED' },
  performerCardSecond: { backgroundColor: '#EAF5FA', borderColor: '#8DB8C8' },
  performerCardThird: { backgroundColor: '#FFF0E6', borderColor: '#D99A6C' },
  performerCardWinner: { width: 168, minHeight: 148, backgroundColor: '#FFF8DC', borderColor: '#E8C54A' },
  performerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  performerRankBadge: { width: 68, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#B9784E', borderWidth: 2, borderColor: '#E3A47D' },
  performerRankBadgeWinner: { backgroundColor: '#D6A900', borderColor: '#F5D86B' },
  performerRankBadgeSecond: { backgroundColor: '#9CA3A8', borderColor: '#E1E5E7' },
  performerRankBadgeThird: { backgroundColor: '#B9784E', borderColor: '#E3A47D' },
  performerRankText: { color: colors.white, fontSize: 10, fontWeight: '900' },
  performerTrophy: { width: 32, height: 32, borderRadius: 16, textAlign: 'center', textAlignVertical: 'center', fontSize: 18, backgroundColor: '#B9784E' },
  trophyGold: { backgroundColor: '#D6A900' },
  trophySilver: { backgroundColor: '#9CA3A8' },
  trophyBronze: { backgroundColor: '#B9784E' },
  performerScope: { color: colors.muted, fontSize: 9, fontWeight: '700', marginTop: 3 },
  leaderboardStatus: { color: colors.muted, fontSize: 12, textAlign: 'center', paddingVertical: spacing.md },
  performerRank: { color: colors.navy, fontSize: 17, fontWeight: '900' },
  performerName: { color: colors.navy, fontSize: 13, fontWeight: '900', marginTop: 4 },
  performerSale: { color: colors.blue, fontSize: 14, fontWeight: '900', marginTop: 8 },
  performerAchievement: { color: '#168B35', fontSize: 11, fontWeight: '800', marginTop: 2 },
  leaderboardList: { gap: spacing.xs, marginTop: spacing.md },
  leaderboardPanel: { marginBottom: spacing.md },
  leaderboardHint: { color: colors.muted, fontSize: 11, marginTop: 2 },
  leaderboardRows: { gap: spacing.sm },
  leaderboardRow: { minWidth: 210, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: 12, backgroundColor: '#F4FAFC', borderWidth: 1, borderColor: '#D9EDF0' },
  leaderboardTopRow: { minWidth: 220, flex: 1 },
  rankBadge: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#168D9A' },
  rankText: { color: colors.white, fontSize: 11, fontWeight: '900' },
  leaderboardCopy: { flex: 1, minWidth: 0 },
  leaderboardName: { color: colors.navy, fontSize: 12, fontWeight: '900' },
  leaderboardDetail: { color: colors.muted, fontSize: 9, marginTop: 2 },
  leaderboardGrowth: { color: '#168B35', fontSize: 10, fontWeight: '900' },
  inlineRoute: { color: colors.blue, fontSize: 13, fontWeight: '800' }, tourPager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, marginTop: spacing.sm, paddingTop: spacing.sm }, tourPagerButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 2 }, tourPagerButtonDisabled: { opacity: 0.35 }, tourPagerIcon: { color: colors.blue, fontSize: 24, lineHeight: 20, fontWeight: '700' }, tourPagerText: { color: colors.blue, fontSize: 10, fontWeight: '800' }, tourPagerCount: { color: colors.muted, fontSize: 10, fontWeight: '800' },
  actionCard: { flex: 1, minWidth: 105, minHeight: 106, borderRadius: 16, padding: spacing.sm, alignItems: 'flex-start', justifyContent: 'flex-start', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, shadowColor: '#173042', shadowOpacity: 0.07, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 }, phoneActionCard: { minHeight: 62, flexDirection: 'row', alignItems: 'center', padding: 6 }, phoneActionIcon: { width: 30, height: 30, borderRadius: 15, marginBottom: 0, marginRight: 6, flexShrink: 0 }, phoneActionCopy: { flex: 1, minWidth: 0 }, phoneActionTitle: { marginTop: 0, textAlign: 'left', fontSize: 10, lineHeight: 12 }, phoneActionDetail: { textAlign: 'left', fontSize: 8, lineHeight: 10 },
  actionCardteal: { backgroundColor: '#E8F8F4', borderColor: '#BFE9DD' }, actionCardblue: { backgroundColor: '#EAF3FD', borderColor: '#C9E0F5' }, actionCardpurple: { backgroundColor: '#F1EBFC', borderColor: '#DED0F6' }, actionCardorange: { backgroundColor: '#FFF3E5', borderColor: '#F3D2A2' }, actionCardyellow: { backgroundColor: '#FFF9E5', borderColor: '#F4E1A3' }, actionCardnavy: { backgroundColor: '#EEF0FA', borderColor: '#D2D7F0' }, actionCardcyan: { backgroundColor: '#E8F8FA', borderColor: '#C2E8EC' }, moreAction: { minHeight: 106 },
  actionIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm }, actionIconteal: { backgroundColor: '#17A98E' }, actionIconblue: { backgroundColor: '#287FD0' }, actionIconpurple: { backgroundColor: '#8661C5' }, actionIconorange: { backgroundColor: '#D98219' }, actionIconyellow: { backgroundColor: '#D2A300' }, actionIconnavy: { backgroundColor: colors.navy }, actionIconcyan: { backgroundColor: '#168D9A' }, disabledActionIcon: { backgroundColor: '#CBD3D7' },
  dashboardFooter: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md, marginTop: spacing.md, gap: spacing.xs }, compactFooter: { backgroundColor: '#E7F8E8', borderTopWidth: 0, borderRadius: 12, padding: spacing.sm, marginTop: spacing.md }, footerMeta: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, footerCopyright: { flex: 1, color: colors.muted, fontSize: 10, fontWeight: '600', textAlign: 'center' }, legalLinks: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: spacing.xs }, legalLink: { color: colors.blue, fontSize: 10, fontWeight: '800', textDecorationLine: 'underline' }, legalSeparator: { color: colors.muted, fontSize: 10 },
  salesValueBox: { width: 132, flexShrink: 0 },
  performanceAmountRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, performanceControl: { flexDirection: 'row', alignItems: 'center' }, performanceSwitch: { width: 76, height: 32, borderRadius: 17, padding: 4, justifyContent: 'center', alignItems: 'flex-start', overflow: 'hidden', backgroundColor: '#A978E8', borderWidth: 2, borderColor: '#173042' }, performanceSwitchPob: { backgroundColor: '#2D9CE5', borderColor: '#173042' }, performanceSwitchLabel: { position: 'absolute', zIndex: 1, fontSize: 10, fontWeight: '900', color: '#FFFFFF', textShadowColor: 'rgba(0, 0, 0, 0.25)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 }, performanceSwitchLabelLeft: { left: 11 }, performanceSwitchLabelRight: { right: 11 }, performanceThumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', shadowColor: '#173042', shadowOpacity: 0.3, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 3, zIndex: 2 }, legendHint: { color: colors.muted, fontSize: 9 },
  kpiScroll: { height: 92, flexGrow: 0, flexShrink: 0 }, kpiScroller: { height: 92, alignItems: 'flex-start', paddingRight: spacing.md, gap: spacing.sm, marginBottom: spacing.md }, compactKpi: { width: 230, height: 92, flex: 0 }, kpis: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md }, kpi: { flex: 1, height: 92, minWidth: 130, flexDirection: 'row', alignItems: 'center', padding: 6, borderRadius: 14, borderWidth: 1 }, kpigreen: { backgroundColor: '#E5F8F0', borderColor: '#C8ECDC' }, kpiblue: { backgroundColor: '#E5F2FC', borderColor: '#C8E1F6' }, kpipurple: { backgroundColor: '#F0EAFE', borderColor: '#DFD1F7' }, kpiIcon: { width: 43, height: 43, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm }, icongreen: { backgroundColor: '#22B59D' }, iconblue: { backgroundColor: '#2D9CE5' }, iconpurple: { backgroundColor: '#A978E8' }, iconprimary: { backgroundColor: '#0D6EFD' }, iconsuccess: { backgroundColor: '#198754' }, iconwarning: { backgroundColor: '#FFC107' }, icondanger: { backgroundColor: '#DC3545' }, icongray: { backgroundColor: '#6C757D' }, kpiCopy: { flex: 1, minWidth: 0, alignSelf: 'stretch', justifyContent: 'flex-start', paddingTop: 0 }, kpiLabel: { height: 24, color: colors.ink, fontSize: 11, lineHeight: 12, fontWeight: '700' }, kpiValue: { color: '#101820', fontSize: 20, lineHeight: 22, fontWeight: '900', marginTop: 0 }, kpiDetail: { color: colors.ink, fontSize: 9, lineHeight: 11, marginTop: 0 },
  panel: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: spacing.md, overflow: 'hidden', shadowColor: '#173042', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 }, tourPanel: { flex: 1, minWidth: 0 }, tourTitleCopy: { flex: 1, minWidth: 0 }, routeLabel: { color: colors.muted, fontSize: 11, fontWeight: '700', marginTop: 3 }, insights: { gap: spacing.md, minWidth: 0 }, panelTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm }, panelTitle: { color: colors.navy, fontSize: 17, fontWeight: '800' }, smallCount: { fontSize: 11, fontWeight: '600' }, sectionTitle: { color: colors.navy, fontSize: 18, fontWeight: '800' }, link: { color: '#146DC1', fontSize: 12, fontWeight: '800' }, typeTabsScroll: { height: 34, flexGrow: 0, flexShrink: 0 }, typeTabs: { gap: 6, alignItems: 'flex-start' }, typeTab: { alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 14, backgroundColor: '#F1F4F5' }, typeTabActive: { backgroundColor: '#E5F8F0' }, typeTabText: { color: '#19343D', fontSize: 10, fontWeight: '800' }, typeTabTextActive: { color: '#0F6B54' },
  tableHead: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border }, tableIndex: { width: 28, color: colors.muted, fontSize: 9, textAlign: 'center' }, tableCustomer: { flex: 1, color: colors.muted, fontSize: 9, fontWeight: '700' }, tableType: { width: 70, color: colors.muted, fontSize: 9, fontWeight: '700' }, tableStatus: { width: 108, color: colors.muted, fontSize: 9, fontWeight: '700' }, consentSwitch: { width: 108, height: 28, borderRadius: 15, padding: 3, justifyContent: 'center', alignItems: 'flex-start', overflow: 'hidden', backgroundColor: '#FFF4E5', borderWidth: 1, borderColor: '#E39A35' }, consentSwitchVerified: { backgroundColor: '#E5F8F0', borderColor: '#22B59D' }, consentSwitchLabel: { position: 'absolute', zIndex: 1, color: colors.ink, fontSize: 8, fontWeight: '900' }, consentSwitchLabelLeft: { left: 8 }, consentSwitchLabelRight: { right: 8 }, consentSwitchThumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.white, shadowColor: '#173042', shadowOpacity: 0.25, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2, zIndex: 2 }, visitRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border, gap: spacing.sm }, visitNumber: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#E2F7E7', color: '#19343D', textAlign: 'center', paddingTop: 5, fontWeight: '900', fontSize: 13 }, visitMain: { flex: 1, minWidth: 0 }, visitName: { color: colors.ink, fontSize: 13, fontWeight: '800' }, visitNameLink: { color: '#19343D', fontWeight: '900' }, visitLocation: { color: colors.muted, fontSize: 10 }, visitType: { width: 70, color: '#19343D', fontSize: 9, fontWeight: '800' }, statusPill: { width: 108, flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 5, paddingHorizontal: 5, borderRadius: 12 }, statusDone: { backgroundColor: '#DDF6E5' }, statusPending: { backgroundColor: '#FFF4E5' }, statusDot: { width: 9, height: 9, borderRadius: 5 }, statusDotDone: { backgroundColor: '#22B59D' }, statusDotPending: { backgroundColor: '#E39A35' }, statusText: { flex: 1, color: colors.ink, fontSize: 9, fontWeight: '700' }, emptyState: { color: colors.muted, fontSize: 12, paddingVertical: spacing.md, textAlign: 'center' },
  salesPanel: { minHeight: 150, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minWidth: 0 }, salesCopy: { flex: 1, minWidth: 0 }, salesValue: { color: '#168B35', fontSize: 27, fontWeight: '900', marginTop: 9 }, salesDetail: { color: '#239C38', fontSize: 12, fontWeight: '800', marginTop: 3 }, muted: { color: colors.muted, fontWeight: '500' }, bars: { width: 150, height: 82, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-end', gap: 7, flexShrink: 0 }, barColumn: { height: 82, width: 19, alignItems: 'center', justifyContent: 'flex-end', flexShrink: 0 }, barPair: { height: 66, flexDirection: 'row', alignItems: 'flex-end', gap: 2 }, bar: { width: 7, borderRadius: 3 }, pobBar: { backgroundColor: '#2D9CE5' }, sobBar: { backgroundColor: '#A978E8' }, barLabel: { color: colors.muted, fontSize: 8, marginTop: 3 }, legend: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: -spacing.sm }, legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 }, legendDot: { width: 7, height: 7, borderRadius: 4 }, legendText: { color: colors.muted, fontSize: 9, fontWeight: '700' }, progressPanel: { flexGrow: 1, flexBasis: 130, minHeight: 160, minWidth: 0 }, progressBody: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: spacing.sm, minWidth: 0 }, ring: { width: 72, height: 72, flexShrink: 0, borderRadius: 36, borderWidth: 10, borderColor: '#19B99D', borderLeftColor: '#D4F2EC', alignItems: 'center', justifyContent: 'center' }, ringText: { color: colors.navy, fontSize: 20, fontWeight: '900' }, progressText: { flex: 1, flexShrink: 1, color: colors.ink, fontSize: 11, fontWeight: '800', lineHeight: 15 }, monthPanel: { flexGrow: 1, flexBasis: 130, minHeight: 160, minWidth: 0 }, monthRow: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border }, monthCopy: { flex: 1, minWidth: 0 }, monthLabel: { color: colors.ink, fontSize: 10, fontWeight: '700' }, monthDetail: { color: colors.muted, fontSize: 8, marginTop: 2 }, monthValue: { color: colors.navy, fontSize: 10, fontWeight: '900' }, insightRow: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start', gap: spacing.sm, width: '100%', minWidth: 0 },
  reportingPanel: { marginBottom: spacing.md, padding: spacing.md, borderRadius: 16, borderWidth: 1, borderColor: '#E4A2A2', backgroundColor: '#FFF1F1' }, reportingUnavailable: { backgroundColor: '#FFF4E5', borderColor: '#E5C27D' }, reportingHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm }, reportingTitle: { color: '#A42D2D', fontSize: 16, fontWeight: '900' }, reportingMessage: { color: '#7B4B4B', fontSize: 11, lineHeight: 16, marginTop: 3 }, reportingCount: { color: '#A42D2D', fontSize: 11, fontWeight: '900' }, reportingCards: { gap: spacing.sm, paddingTop: spacing.md, paddingRight: spacing.md }, reportingCard: { minWidth: 132, minHeight: 78, borderRadius: 12, padding: spacing.sm, borderWidth: 1, justifyContent: 'space-between' }, reportingCardBlocked: { backgroundColor: '#FFE0E0', borderColor: '#D56A6A' }, reportingCardRejected: { backgroundColor: '#FFF4E5', borderColor: '#E5C27D' }, reportingCardTitle: { fontSize: 11, fontWeight: '900' }, reportingBlockedText: { color: '#A42D2D' }, reportingRejectedText: { color: '#7A5A12' }, reportingDateBox: { alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 7, borderRadius: 5, backgroundColor: colors.white, borderWidth: 1, borderColor: '#E4A2A2' }, reportingDate: { color: colors.ink, fontSize: 10, fontWeight: '800' }, actionSections: { gap: spacing.sm, marginTop: spacing.sm }, actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm, marginBottom: spacing.md }, compactActions: { flexWrap: 'wrap' }, action: { flex: 1, minWidth: 105, minHeight: 75, borderRadius: 13, padding: spacing.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAF3FD', borderWidth: 1, borderColor: '#D4E5F2' }, additionalActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm, marginBottom: spacing.md }, additionalActionsScroll: { gap: spacing.sm, paddingRight: spacing.md, marginTop: spacing.sm, marginBottom: spacing.md }, additionalAction: { minWidth: 145, minHeight: 75 }, primaryAction: { backgroundColor: colors.green, borderColor: colors.green }, disabledAction: { backgroundColor: '#F1F4F5', borderColor: '#D9E0E3', opacity: 0.72 }, actionTitle: { color: colors.navy, fontSize: 12, fontWeight: '800', marginTop: 3, textAlign: 'center' }, actionDetail: { color: colors.muted, fontSize: 10, textAlign: 'center' }, primaryActionText: { color: colors.white }, disabledActionText: { color: colors.muted }, footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm, marginTop: spacing.sm }, logout: { color: colors.green, fontWeight: '800' }, statusBar: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#E7F8E8', borderRadius: 12, padding: spacing.sm, marginTop: spacing.md }, footerText: { color: colors.ink, fontSize: 11, fontWeight: '600' },
  phoneKpis: { gap: spacing.sm, marginBottom: spacing.md }, phoneKpi: { width: 230, height: 92, flex: 0 },
  kpiScrollSpacing: { marginBottom: spacing.md },
  phoneConsentSwitch: { width: 96 }, phoneConsentThumb: { width: 18, height: 18, borderRadius: 9 }, phoneVisitRow: { minHeight: 58 }, phoneVisitType: { color: '#19343D', fontSize: 9, fontWeight: '800', marginTop: 2 }, phoneStatusPill: { width: 96 },
  visitFilterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm, marginBottom: spacing.sm },
  phoneSalesPanel: { flexDirection: 'column', alignItems: 'stretch' }, phoneSalesCopy: { flex: 0 }, phoneSalesValueBox: { width: 'auto', flex: 1 }, phoneBars: { width: '100%', justifyContent: 'space-around', marginTop: spacing.sm },
  phoneInsightRow: { flexDirection: 'column', flexWrap: 'nowrap' }, phoneInsightPanel: { width: '100%', flexGrow: 0, flexBasis: 'auto' },
  nonVisitPanel: { minHeight: 122, justifyContent: 'center' }, nonVisitContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.sm }, nonVisitIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green }, nonVisitCopy: { flexShrink: 1 }, nonVisitTitle: { color: colors.navy, fontSize: 17, fontWeight: '900' }, nonVisitMessage: { color: colors.muted, fontSize: 11, marginTop: 4 }, modernConsentPanel: { marginTop: spacing.md }, modernConsentHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, modernConsentSubtitle: { color: colors.muted, fontSize: 10, marginTop: 3 }, consentProgress: { marginTop: spacing.md }, consentProgressHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm }, consentProgressPercent: { color: colors.navy, fontSize: 24, fontWeight: '900' }, consentProgressCount: { color: colors.muted, fontSize: 10, fontWeight: '800' }, consentProgressTrack: { height: 12, marginTop: spacing.sm, borderRadius: 6, backgroundColor: '#D4F2EC', overflow: 'hidden' }, consentProgressFill: { height: '100%', borderRadius: 6, backgroundColor: '#19B99D' }, consentProgressHint: { color: colors.muted, fontSize: 10, marginTop: 6 }, noConsentVisits: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg }, noConsentVisitsText: { flex: 1, color: colors.muted, fontSize: 12, fontWeight: '800' }, legalOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, backgroundColor: 'rgba(8, 27, 37, 0.55)' }, legalBackdrop: { ...StyleSheet.absoluteFillObject }, legalModal: { width: '100%', maxWidth: 520, maxHeight: '75%', padding: spacing.md, borderRadius: 18, backgroundColor: colors.white }, legalModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.sm }, legalModalTitle: { flex: 1, color: colors.navy, fontSize: 17, fontWeight: '900' }, legalClose: { color: colors.muted, fontSize: 28, lineHeight: 28 }, legalModalText: { color: colors.ink, fontSize: 13, lineHeight: 20 }, ...{ progressPanel: { display: 'none' } },
});
