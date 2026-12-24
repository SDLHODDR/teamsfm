import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Keyboard, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TextInput as NativeTextInput, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useAppContext } from '../context/AppContext';
import { recordGpsEvent } from '../services/gpsService';
import AppHeader from '../components/AppHeader';
import { authService } from '../services/authService';
import { colors, spacing } from '../theme';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';

function TextInput({ submitBehavior, ...props }) {
  if (props.placeholder === 'Qty (50+)') {
    const selected = Number(props.value || 0);
    return <View style={styles.aspQuantitySelector}>{ASP_QUANTITIES.map((quantity) => <Pressable key={quantity} accessibilityRole="button" accessibilityLabel={`Quantity ${quantity}`} onPress={() => props.onChangeText?.(selected === quantity ? '' : String(quantity))} style={[styles.aspQuantityOption, selected === quantity && styles.aspQuantityOptionSelected]}><Text style={[styles.aspQuantityOptionText, selected === quantity && styles.aspQuantityOptionTextSelected]}>{quantity}</Text></Pressable>)}</View>;
  }
  const onChangeText = props.placeholder === 'Qty (50+)'
    ? (value) => props.onChangeText?.(aspQuantityInput(value, props.value || ''))
    : props.onChangeText;
  return <NativeTextInput {...props} onChangeText={onChangeText} blurOnSubmit={submitBehavior === 'blur' ? true : props.blurOnSubmit} />;
}

const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const monthLabel = (date) => date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const list = (value) => Array.isArray(value) ? value : [];
const reportingDate = (value) => {
  if (!value) return dateString(new Date());
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const legacyMatch = text.match(/^(\d{2})-([A-Za-z]{3})-(\d{4})$/);
  if (legacyMatch) {
    const months = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
    const month = months[legacyMatch[2].toLowerCase()];
    if (month !== undefined) return dateString(new Date(Number(legacyMatch[3]), month, Number(legacyMatch[1])));
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? dateString(new Date()) : dateString(parsed);
};
const number = (value) => Number(value || 0);
const hasCustomerAvailability = (customer) => Number(customer?.customer_type_id || customer?.cust_type_id || customer?.customer_type) === 2;
const ASP_QUANTITIES = [50, 75, 100];
const aspQuantityInput = (value, previous = '') => {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return '';
  if (['1', '5', '7', '10', ...ASP_QUANTITIES.map(String)].includes(digits)) return digits;
  return previous;
};

async function pickInvoice() {
  try {
    const DocumentPicker = require('expo-document-picker');
    const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true, multiple: false });
    return result.canceled ? null : result.assets?.[0] || null;
  } catch {
    Alert.alert('Invoice upload', 'This app build does not include the document picker. Rebuild the development app and try again.');
    return null;
  }
}

async function downloadCampaignReport(order) {
  const reportUrl = order?.report_url || order?.reportUrl;
  if (reportUrl) {
    try {
      const downloadUrl = reportUrl.includes('directurl=')
        ? reportUrl
        : `${reportUrl}${reportUrl.includes('?') ? '&' : '?'}directurl=1`;
      const FileSystem = require('expo-file-system');
      const filename = `campaign-order-${order?.order_id || order?.id || Date.now()}-${Date.now()}.pdf`;
      const { File, Directory, Paths } = FileSystem;
      if (!File?.downloadFileAsync || !Directory?.pickDirectoryAsync || !Paths?.cache) throw new Error('The current app build does not include the FileSystem download API.');
      const result = await File.downloadFileAsync(downloadUrl, new File(Paths.cache, filename), { idempotent: true });
      if (!result?.uri) throw new Error('The report endpoint did not return a PDF file.');
      const pdfBytes = new Uint8Array(await result.arrayBuffer());
      const pdfHeader = String.fromCharCode(...pdfBytes.slice(0, 5));
      if (pdfHeader !== '%PDF-') throw new Error('The report endpoint returned a non-PDF response.');

      if (Platform.OS === 'android') {
        const directory = await Directory.pickDirectoryAsync();
        if (!directory) return;
        const target = directory.createFile(filename, 'application/pdf');
        await target.write(pdfBytes);
        Alert.alert('Report downloaded', `${filename} was saved to the selected folder.`);
      } else {
        if (await result.canPreview()) await result.preview();
        else Alert.alert('Report downloaded', `${filename} is available in the app files.`);
      }
    } catch {
      Alert.alert('Report download', 'Unable to download the PDF report. Please ensure the latest API and app build are running.');
    }
    return;
  }
  Alert.alert('Report download', 'This order does not include a report download URL. Refresh the orders and try again.');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

async function createPobSobDayPdf({ date, activeType, orders, getOrder }) {
  const Print = require('expo-print');
  const details = await Promise.all(orders.map((order) => getOrder(order)));
  const sections = details.map((detail, index) => {
    const items = list(detail?.items || detail?.products || detail?.order_items);
    const rows = items.map((item, itemIndex) => `<tr><td>${itemIndex + 1}</td><td>${escapeHtml(item.product || item.name || item.product_name || 'Product')}</td><td>${escapeHtml(item.rate || item.price || 0)}</td><td>${escapeHtml(item.quantity || item.qty || 0)}</td><td>${escapeHtml(item.free_quantity || item.free_qty || 0)}</td><td>${escapeHtml(money(item.amount ?? item.total))}</td></tr>`).join('');
    return `<section class="order"><h2>Order ${index + 1} · ${escapeHtml(detail?.customer || detail?.customer_name || 'Customer')}</h2><p><b>Order ID:</b> ${escapeHtml(detail?.order_id || '-')} &nbsp; <b>Order To:</b> ${escapeHtml(detail?.order_to || detail?.orderTo || '-')} &nbsp; <b>Total:</b> ${escapeHtml(money(detail?.amount ?? detail?.total))}</p><table><thead><tr><th>No</th><th>Items</th><th>Rate</th><th>Quantity</th><th>Free Quantity</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table></section>`;
  }).join('');
  const html = `<html><head><meta name="viewport" content="width=device-width, initial-scale=1" /><style>body{font-family:Arial,sans-serif;color:#111;font-size:11px}h1{font-size:20px;margin-bottom:4px}h2{font-size:14px;margin:0 0 5px}.subtitle{color:#555;margin-bottom:18px}.order{page-break-inside:avoid;margin-bottom:22px}table{width:100%;border-collapse:collapse}th{background:#ccc}th,td{border:1px solid #555;padding:4px;text-align:left}td:nth-child(n+3),th:nth-child(n+3){text-align:right}</style></head><body><h1>Shree Dhootapapeshwar Ltd.</h1><div class="subtitle">${escapeHtml(activeType)} orders · ${escapeHtml(date)} · ${orders.length} order${orders.length === 1 ? '' : 's'}</div>${sections}</body></html>`;
  const result = await Print.printToFileAsync({ html });
  if (!result?.uri) throw new Error('The PDF could not be created.');
  const FileSystem = require('expo-file-system/legacy');
  const initialUri = FileSystem.StorageAccessFramework.getUriForDirectoryInRoot('Download');
  const permission = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync(initialUri);
  if (!permission.granted) return;
  const filename = `sfm-${activeType.toLowerCase()}-${date}.pdf`;
  const destinationUri = await FileSystem.StorageAccessFramework.createFileAsync(permission.directoryUri, filename, 'application/pdf');
  const base64 = await FileSystem.readAsStringAsync(result.uri, { encoding: FileSystem.EncodingType.Base64 });
  await FileSystem.writeAsStringAsync(destinationUri, base64, { encoding: FileSystem.EncodingType.Base64 });
  Alert.alert('Download complete', `${filename} was saved to the selected folder.`);
}

function StateView({ loading, error, onRetry, children }) {
  if (loading) return <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading module data…</Text></View>;
  if (error) return <View style={styles.state}><Text style={styles.errorTitle}>Unable to load this module</Text><Text style={styles.stateText}>{error}</Text><Pressable onPress={onRetry} style={styles.retry}><Text style={styles.retryText}>Retry</Text></Pressable></View>;
  return children;
}

function ModuleShell({ title, subtitle, children }) {
  const { isLandscape } = useResponsiveLayout();
  return <View><AppHeader mobileCompact={!isLandscape} title={title} subtitle={subtitle} />{children}</View>;
}

function SummaryCard({ label, value, detail, tone = 'blue' }) {
  return <View style={[styles.summaryCard, tone === 'green' ? styles.summaryGreen : tone === 'purple' ? styles.summaryPurple : styles.summaryBlue]}>
    <Text style={styles.summaryLabel}>{label}</Text><Text style={styles.summaryValue}>{value}</Text><Text style={styles.summaryDetail}>{detail}</Text>
  </View>;
}

function MonthBar({ date, onMove, status }) {
  return <View style={styles.monthBar}><Pressable accessibilityLabel="Previous month" onPress={() => onMove(-1)} style={styles.monthButton}><Text style={styles.monthButtonText}>‹</Text></Pressable><View style={styles.monthCopy}><Text style={styles.monthTitle}>{monthLabel(date)}</Text>{status ? <Text style={styles.monthStatus}>{status}</Text> : null}</View><Pressable accessibilityLabel="Next month" onPress={() => onMove(1)} style={styles.monthButton}><Text style={styles.monthButtonText}>›</Text></Pressable></View>;
}

export function TourPlansScreen() {
  const { isPhone, isLandscape } = useResponsiveLayout();
  const compactCalendar = isPhone && !isLandscape;
  const [date, setDate] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1); });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editorDay, setEditorDay] = useState(null);
  const [detailDay, setDetailDay] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const load = useCallback(async (target = date) => { setLoading(true); setError(''); try { setData(await authService.getTourPlans(monthKey(target))); } catch (e) { setError(e.message || 'Unable to load tour plans.'); } finally { setLoading(false); } }, [date]);
  useEffect(() => { const request = setTimeout(() => load(), 0); return () => clearTimeout(request); }, [load]);
  const days = useMemo(() => buildTourPlanDays(date, data?.days, drafts), [date, data?.days, drafts]);
  const finalized = ['A', 'T'].includes(String(data?.status || '').toUpperCase());
  const currentMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const editableMonth = date > currentMonth;
  const calendarReadOnly = finalized || !editableMonth;
  const workingDays = days.filter((day) => !['holiday', 'sunday'].includes(day.kind));
  const canSubmit = !finalized && workingDays.length > 0 && workingDays.every((day) => (day.activity || day.activity_type) && (day.activity_type !== 'F' || day.route_id || day.routeId));
  async function submitPlan() {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      await authService.submitTourPlan({ month: monthKey(date), days: workingDays.filter((day) => day.activity || day.activity_type || day.route_id).map((day) => ({ date: `${monthKey(date)}-${String(day.dayNumber).padStart(2, '0')}`, activity_type: day.activity_type || 'F', activity: day.activity || day.title || '', route_id: day.route_id || day.routeId || null, tour_hq: day.tour_hq || null, remark: day.remarks || day.remark || '' })) });
      await load(date);
      Alert.alert('Tour plan submitted', 'The tour plan was sent for authorization.');
    } catch (submitError) {
      Alert.alert('Unable to submit tour plan', submitError.message || 'Please try again.');
    } finally { setSubmitting(false); }
  }
  const fiscalStart = new Date(new Date().getFullYear() - (new Date().getMonth() < 3 ? 1 : 0), 3, 1);
  const fiscalEnd = new Date(fiscalStart.getFullYear() + 1, 2, 1);
  const moveMonth = (amount) => { const next = new Date(date.getFullYear(), date.getMonth() + amount, 1); if (next >= fiscalStart && next <= fiscalEnd) setDate(next); };
  return <ModuleShell title="Tour Plans" subtitle="Plan and review monthly field activity."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}><MonthBar date={date} onMove={moveMonth} status={data?.status === 'A' ? 'Approved' : data?.status === 'T' ? 'Pending authorization' : editableMonth ? 'Open for planning' : 'Planned month'} /><StateView loading={loading && !data} error={error} onRetry={() => load()}>{data ? <><View style={styles.summaryRow}><SummaryCard label="Planned days" value={days.filter((day) => day.activity || day.route_id).length} detail="This month" /><SummaryCard label="Visits" value={days.reduce((total, day) => total + number(day.total_customer_count), 0)} detail="Customers planned" tone="green" /><SummaryCard label="Status" value={data.status === 'A' ? 'Approved' : data.status === 'T' ? 'Pending' : editableMonth ? 'Open' : 'Planned'} detail="Plan state" tone="purple" /></View><View style={styles.tourPlanHint}><Text style={styles.tourPlanHintText}>{editableMonth && !finalized ? 'Tap a working day to open the tour planning drawer.' : 'Tap a planned day to view route, customer, and employee details.'}</Text></View><TourPlanCalendar compact={compactCalendar} date={date} days={days} readOnly={calendarReadOnly} onSelectDay={(day) => { if (editableMonth && !finalized) setEditorDay(day); else if (day.route_id) setDetailDay(day); }} />{editableMonth && !finalized ? <Pressable disabled={!canSubmit || submitting} onPress={submitPlan} style={[styles.authorizationButton, (!canSubmit || submitting) && styles.saveButtonDisabled]}><Text style={styles.authorizationButtonText}>{submitting ? 'Sending...' : 'Send for authorization'}</Text></Pressable> : null}</> : null}</StateView></ScrollView><TourPlanDetailModal visible={Boolean(detailDay)} day={detailDay} month={date} onClose={() => setDetailDay(null)} /><TourPlanEditorModal visible={Boolean(editorDay)} day={editorDay} month={date} readOnly={false} onClose={() => setEditorDay(null)} onSaved={(savedDay) => { setDrafts((current) => ({ ...current, [String(savedDay.dayNumber || savedDay.date)]: savedDay })); setEditorDay(null); void load(date); }} /></ModuleShell>;
}

function tourDayNumber(day) {
  const value = String(day?.date ?? '');
  if (value.includes('-')) return Number(value.split('-').pop());
  return Number(value);
}

function buildTourPlanDays(date, source, drafts) {
  const byDay = {};
  list(source).forEach((item) => { const dayNumber = tourDayNumber(item); if (dayNumber) byDay[dayNumber] = { ...item, dayNumber }; });
  Object.values(drafts || {}).forEach((item) => { const dayNumber = tourDayNumber(item); if (dayNumber) byDay[dayNumber] = { ...byDay[dayNumber], ...item, dayNumber, kind: 'draft' }; });
  const count = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return Array.from({ length: count }, (_, index) => {
    const dayNumber = index + 1;
    const current = byDay[dayNumber] || {};
    const calendarDate = new Date(date.getFullYear(), date.getMonth(), dayNumber);
    const sunday = calendarDate.getDay() === 0;
    const activity = String(current.activity_type === 'F' ? 'Field Work' : current.activity_description || current.activity || current.title || '').trim();
    const activityText = activity.toLowerCase();
    const nonWorking = sunday || ['holiday', 'leave', 'sunday'].some((term) => activityText.includes(term));
    const kind = current.kind || (sunday ? 'sunday' : activityText.includes('leave') ? 'leave' : activityText.includes('holiday') ? 'holiday' : activityText.includes('meeting') ? 'meeting' : current.route_id ? 'route' : 'empty');
    const routeName = current.route_name || current.routeName || current.town || current.name || 'Unnamed route';
    const now = new Date();
    const isToday = calendarDate.getFullYear() === now.getFullYear() && calendarDate.getMonth() === now.getMonth() && dayNumber === now.getDate();
    return { ...current, dayNumber, date: dayNumber, weekday: calendarDate.toLocaleDateString('en-IN', { weekday: 'short' }), kind, isToday, title: current.route_id ? routeName : activity || (sunday ? 'Sunday' : 'Open'), town: current.town, route_name: current.route_name || current.routeName || current.town || current.name || '', activity: nonWorking ? '' : activity, activity_description: current.activity_description || activity, customer_counts: list(current.customer_counts), total_customer_count: number(current.total_customer_count), remarks: current.remarks || current.remark || '' };
  });
}

function TourPlanCalendar({ compact, date, days, readOnly, onSelectDay }) {
  const byDay = Object.fromEntries(days.map((day) => [day.dayNumber, day]));
  const renderPlannedDay = (item) => { const tone = item.kind === 'meeting' ? styles.tourCalendarMeeting : item.kind === 'leave' ? styles.tourCalendarLeave : item.kind === 'holiday' ? styles.tourCalendarHoliday : item.kind === 'sunday' ? styles.tourCalendarSunday : styles.tourCalendarFieldWork; const statusText = item.kind === 'leave' ? styles.tourCalendarLeaveText : item.kind === 'holiday' ? styles.tourCalendarHolidayText : item.kind === 'sunday' ? styles.tourCalendarSundayText : null; return <View style={[styles.tourCalendarContent, tone, item.isToday && styles.tourCalendarToday]}>{item.route_id ? <><Text style={styles.tourCalendarLabel} numberOfLines={2}>{item.route_name || item.routeName || item.town || item.name || item.title || 'Unnamed route'}</Text><Text style={styles.tourCalendarCount} numberOfLines={1}>{item.total_customer_count || list(item.customer_counts).reduce((sum, count) => sum + number(count.count), 0)} visits</Text>{item.remarks ? <Text style={styles.tourCalendarMeta} numberOfLines={1}>{item.remarks}</Text> : null}</> : <Text style={[styles.tourCalendarLabel, statusText]} numberOfLines={2}>{item.title || item.activity || 'Open'}</Text>}</View>; };
  return <View style={[styles.tourCalendar, compact && styles.tourCalendarCompact]}><View style={styles.weekRow}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, index) => <Text key={`${label}-${index}`} style={styles.weekLabel}>{label}</Text>)}</View><View style={styles.tourCalendarGrid}>{calendarCells(date).map((day, index) => { if (!day) return <View key={`empty-${index}`} style={[styles.tourCalendarBlank, compact && styles.tourCalendarBlankCompact]} />; const item = byDay[day] || { dayNumber: day, kind: 'empty', title: 'Open', activity: '' }; const holiday = item.kind === 'holiday'; const cellTone = item.kind === 'leave' ? styles.tourCalendarCellLeave : item.kind === 'holiday' ? styles.tourCalendarCellHoliday : item.kind === 'sunday' ? styles.tourCalendarCellSunday : null; return <Pressable accessibilityRole="button" accessibilityLabel={`Tour plan date ${day}`} key={`${date.getFullYear()}-${date.getMonth()}-${day}`} disabled={item.kind === 'sunday' || Boolean(readOnly && !item.route_id && holiday)} onPress={() => onSelectDay(item)} style={[styles.tourCalendarCell, compact && styles.tourCalendarCellCompact, cellTone, item.route_id && styles.tourCalendarRoute, compact && item.isToday && styles.tourCalendarCompactToday]}><Text style={styles.tourCalendarDay}>{String(day).padStart(2, '0')}</Text>{compact ? null : renderPlannedDay(item, day)}{!compact && !readOnly && !item.route_id && !holiday ? <Text style={styles.tourCalendarOpen}>+ Add</Text> : null}</Pressable>; })}</View>{compact ? null : <View style={styles.tourLegend}><Text style={styles.legendItem}>● Field Work</Text><Text style={styles.legendHoliday}>● Holiday</Text><Text style={styles.legendSunday}>● Sunday</Text><Text style={styles.legendLeave}>● Leave</Text><Text style={styles.legendOpen}>● Open day</Text></View>}</View>;
}

function isVerifiedCustomer(customer) {
  return customer?.verified === true || customer?.verified === 1 || customer?.is_verified === true || customer?.consent_verified === true;
}

function customerName(customer) {
  return customer?.name || customer?.customer_name || customer?.outlet_name || 'Customer';
}

function TourPlanDetailModal({ visible, day, month, onClose }) {
  const [customers, setCustomers] = useState([]);
  const [customersLoading, setCustomersLoading] = useState(false);
  const [customersError, setCustomersError] = useState('');
  const [customersOpen, setCustomersOpen] = useState(false);
  const counts = list(day?.customer_counts);
  const visits = day?.total_customer_count || counts.reduce((sum, count) => sum + number(count.count), 0);
  const routeName = day?.route_name || day?.town || 'Route';
  const employee = day?.joint_employee_name || (day?.joint_employee_id ? `Employee #${day.joint_employee_id}` : 'No joint employee');
  useEffect(() => {
    if (!visible || !day?.route_id) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      if (!active) return;
      setCustomersOpen(false); setCustomersError(''); setCustomersLoading(true);
      authService.getRouteCustomers(day.route_id).then((response) => {
        if (active) setCustomers(list(response?.customers || response?.data?.customers));
      }).catch((loadError) => {
        if (active) setCustomersError(loadError.message || 'Unable to load customers.');
      }).finally(() => active && setCustomersLoading(false));
    }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [visible, day?.route_id]);
  if (!day) return null;
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><View style={styles.drawerOverlay}><Pressable style={styles.drawerBackdrop} onPress={onClose} /><View style={styles.drawerCard}><View style={styles.drawerHandle} /><View style={styles.drawerHeader}><View style={styles.drawerHeaderCopy}><Text style={styles.drawerTitle}>Route details</Text><Text style={styles.drawerSubtitle}>{monthLabel(month)} · Day {day.dayNumber}</Text></View><Pressable onPress={onClose} style={styles.drawerClose}><Text style={styles.drawerCloseText}>×</Text></Pressable></View><ScrollView contentContainerStyle={styles.drawerContent}><View style={styles.detailCallout}><Text style={styles.detailCalloutEyebrow}>Planned route</Text><Text style={styles.detailCalloutTitle}>{routeName}</Text><Text style={styles.detailCalloutMeta}>Day {String(day.dayNumber).padStart(2, '0')} · Route {day.route_id}</Text></View><View style={styles.detailFact}><Text style={styles.detailFactLabel}>Route name</Text><Text style={styles.detailFactValue}>{routeName}</Text></View><View style={styles.detailFact}><Pressable onPress={() => setCustomersOpen((open) => !open)} style={styles.accordionHeader}><View><Text style={styles.detailFactLabel}>Customer types and visits</Text><Text style={styles.detailFactSub}>{visits} total visits · {customers.length || counts.length} categories</Text></View><Text style={styles.accordionChevron}>{customersOpen ? '⌃' : '⌄'}</Text></Pressable>{customersOpen ? <View style={styles.customerList}>{customersLoading ? <Text style={styles.customerListHint}>Loading customers...</Text> : customersError ? <Text style={styles.customerListHint}>{customersError}</Text> : customers.length ? customers.map((customer, index) => <View key={`${customer.customer_id || customer.id || customerName(customer)}-${index}`} style={styles.customerItem}><View style={styles.customerAvatar}><Text style={styles.customerAvatarText}>♙</Text></View><View style={styles.customerCopy}><Text style={styles.customerName} numberOfLines={1}>{customerName(customer)}</Text><Text style={styles.customerType} numberOfLines={1}>{customer.customer_type || customer.type || 'Customer'}</Text></View><Text style={[styles.customerBadge, isVerifiedCustomer(customer) ? styles.customerBadgeVerified : styles.customerBadgeUnverified]}>{isVerifiedCustomer(customer) ? 'Verified' : 'Unverified'}</Text></View>) : <Text style={styles.customerListHint}>No customer details available for this route.</Text>}</View> : null}</View><View style={styles.detailFact}><Text style={styles.detailFactLabel}>Work with employee</Text><Text style={styles.detailFactValue}>{employee}</Text></View><View style={styles.detailFact}><Text style={styles.detailFactLabel}>Remarks</Text><Text style={styles.detailFactValue}>{day.remarks || 'No remarks added'}</Text></View></ScrollView></View></View></Modal>;
}

function TourPlanEditorModal({ visible, day, month, readOnly, onClose, onSaved, onSubmit }) {
  const [activities, setActivities] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [activityType, setActivityType] = useState('F');
  const [activity, setActivity] = useState('Field Work');
  const [routeId, setRouteId] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const dayNumber = Number(day?.date || 1);
  const date = month ? `${monthKey(month)}-${String(dayNumber).padStart(2, '0')}` : '';
  useEffect(() => {
    if (!visible || !day) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      const initialActivityType = day.activity_type || 'F';
      setActivityType(initialActivityType); setActivity(initialActivityType === 'F' ? 'Field Work' : day.activity || day.title || 'Field Work'); setRouteId(day.route_id || day.routeId || null); setRemarks(day.remarks || day.remark || ''); setError(''); setLoading(true);
      Promise.all([authService.getTourPlanActivities(), initialActivityType === 'F' ? authService.getTourPlanRoutes(date) : Promise.resolve({ routes: [] })]).then(([activityData, routeData]) => { if (!active) return; setActivities(list(activityData?.activities)); setRoutes(list(routeData?.routes)); }).catch((loadError) => active && setError(loadError.message || 'Unable to load tour plan options.')).finally(() => active && setLoading(false));
    }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [visible, day, date]);
  async function save() {
    if (readOnly) return;
    if (onSubmit) { onSubmit(); return; }
    if (!activityType || (activityType === 'F' && !routeId)) { setError('Select an activity and a route for Field Work.'); return; }
    setSaving(true); setError('');
    try {
      await authService.saveTourPlanDraft({ month: monthKey(month), day: { date, activity_type: activityType, activity, route_id: activityType === 'F' ? routeId : null, remark: remarks } });
      const selectedRoute = routes.find((item) => String(item.route_id || item.id) === String(routeId));
      const selectedRouteName = selectedRoute?.route_name || selectedRoute?.town || selectedRoute?.name || day.route_name || day.town || `Route ${routeId}`;
      onSaved({ ...day, date: dayNumber, activity_type: activityType, activity: activityType === 'F' ? 'Field Work' : activity, route_id: activityType === 'F' ? routeId : null, routeId: activityType === 'F' ? routeId : null, title: activityType === 'F' ? selectedRouteName : activity, route_name: activityType === 'F' ? selectedRouteName : '', town: selectedRoute?.town || day.town, customer_counts: list(selectedRoute?.customer_counts || day.customer_counts), total_customer_count: number(selectedRoute?.total_customer_count ?? selectedRoute?.customer_count ?? day.total_customer_count), remarks, kind: 'draft' });
    } catch (saveError) { setError(saveError.message || 'Unable to save the tour plan.'); } finally { setSaving(false); }
  }
  if (!day || !month) return null;
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><View style={styles.drawerOverlay}><Pressable style={styles.drawerBackdrop} onPress={onClose} /><View style={styles.editorDrawerCard}><View style={styles.drawerHandle} /><View style={styles.drawerHeader}><View style={styles.drawerHeaderCopy}><Text style={styles.drawerTitle}>{readOnly ? 'Tour plan details' : `Plan for ${day?.weekday || ''}, ${dayNumber} ${month.toLocaleDateString('en-IN', { month: 'long' })}`}</Text><Text style={styles.drawerSubtitle}>{readOnly ? 'Approved tour plan' : 'Add or update this day plan'}</Text></View><Pressable onPress={onClose} style={styles.drawerClose}><Text style={styles.drawerCloseText}>×</Text></Pressable></View><ScrollView contentContainerStyle={styles.drawerContent} keyboardShouldPersistTaps="handled">{loading ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading options...</Text></View> : null}<ChoiceList label="Activity" value={activityType} placeholder="Select activity" options={activities.map((item) => ({ id: item.activity_type || item.code, name: item.activity_description || item.description || item.name }))} onSelect={(value) => { const selected = activities.find((item) => (item.activity_type || item.code) === value); setActivityType(value); setActivity(selected?.activity_description || selected?.description || selected?.name || value); setRouteId(null); if (value === 'F') authService.getTourPlanRoutes(date).then((result) => setRoutes(list(result?.routes))).catch(() => setRoutes([])); else setRoutes([]); }} disabled={readOnly || loading} /><ChoiceList label="Route" value={routeId} placeholder={activityType === 'F' ? 'Select route' : 'Not required'} options={routes.map((item) => ({ id: item.route_id || item.id, name: `${item.route_id || item.id} · ${item.town || item.route_name || item.name || ''}` }))} onSelect={setRouteId} disabled={readOnly || loading || activityType !== 'F'} /><Text style={styles.formLabel}>Remarks</Text><TextInput value={remarks} onChangeText={setRemarks} editable={!readOnly} multiline numberOfLines={4} returnKeyType="done" submitBehavior="blur" onSubmitEditing={() => Keyboard.dismiss()} placeholder="Enter remarks" placeholderTextColor={colors.muted} style={[styles.expenseInput, styles.expenseRemark, readOnly && styles.readOnlyInput]} />{error ? <Text style={styles.formError}>{error}</Text> : null}{!readOnly ? <Pressable disabled={saving || loading} onPress={save} style={[styles.saveButton, styles.drawerSaveButton, (saving || loading) && styles.saveButtonDisabled]}><Text style={styles.drawerSaveButtonText}>{saving ? 'Saving...' : '✓  Save draft'}</Text></Pressable> : null}</ScrollView></View></View></Modal>;
}

function statusTone(status) {
  const value = String(status || '').toLowerCase();
  if (value.includes('reject')) return '#B42318';
  if (value.includes('approv') || value.includes('confirm')) return colors.green;
  return '#B86600';
}

export function FieldWorkScreen({ dayPlans = false }) {
  const { user } = useAuth();
  useEffect(() => { if (dayPlans) void recordGpsEvent('on_demand', user); }, [dayPlans, user]);
  const [date, setDate] = useState(new Date());
  const [data, setData] = useState(null);
  const [options, setOptions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [remarks, setRemarks] = useState('');
  const [townId, setTownId] = useState(null);
  const [routeModal, setRouteModal] = useState(null);
  const [otherRouteDrawer, setOtherRouteDrawer] = useState(false);
  const [activity, setActivity] = useState(null);
  const [unlistedModal, setUnlistedModal] = useState(false);
  const [unlistedForm, setUnlistedForm] = useState(false);
  const [summaryVisible, setSummaryVisible] = useState(false);
  const load = useCallback(async (target = date) => {
    setLoading(true); setError('');
    try {
      const [planData, optionData] = await Promise.all([authService.getDayPlan(dateString(target)), authService.getDayPlanOptions(dateString(target))]);
      setData(planData || {}); setOptions(optionData || {});
      const plan = planData?.day_plan || {};
      setRemarks(plan.remarks || ''); setTownId(plan.start_town_id ?? optionData?.base_town_id ?? null);
    } catch (requestError) { setError(requestError.message || 'Unable to load field work.'); } finally { setLoading(false); }
  }, [date]);
  useEffect(() => { const timer = setTimeout(() => load(), 0); return () => clearTimeout(timer); }, [load]);
  const plan = data?.day_plan || null;
  const routes = list(data?.routes);
  const listed = list(data?.listed_customers);
  const unlisted = list(data?.unlisted_customers);
  const canEdit = !plan || plan.can_edit !== false;
  const towns = list(options?.options?.start_towns || options?.start_towns);
  const openChecklist = (checklist) => { setRouteModal({ ...checklist, workWith: list(options?.work_with) }); void recordGpsEvent('on_demand', user); };
  const saveDraft = async () => {
    if (!remarks.trim()) { setError('Remarks are required.'); return; }
    if (towns.length && townId == null) { setError('Select a start town.'); return; }
    setSaving(true); setError('');
    try {
      await authService.saveDayPlanDraft({ date: dateString(date), remarks: remarks.trim(), ...(townId != null ? { start_town_id: townId } : {}) });
      await recordGpsEvent('periodic', user);
      await load();
    }
    catch (requestError) { setError(requestError.message || 'Unable to save day plan.'); } finally { setSaving(false); }
  };
  const submit = async () => {
    if (!plan?.day_plan_id) return;
    setSaving(true); setError('');
    try { await authService.submitDayPlan(plan.day_plan_id); setSummaryVisible(false); Alert.alert('Day plan submitted', 'The day plan was submitted for authorization.'); void recordGpsEvent('on_demand', user); await load(); }
    catch (requestError) { setError(requestError.message || 'Unable to submit day plan.'); } finally { setSaving(false); }
  };
  const customers = listed.concat(unlisted);
  return <ModuleShell title={dayPlans ? 'Day Plans' : 'Field Work'} subtitle="Build and submit today's field activity plan.">
    <ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}>
      <MonthBar date={date} onMove={(amount) => setDate((current) => new Date(current.getFullYear(), current.getMonth(), current.getDate() + amount))} status={plan?.status || 'New day plan'} />
      <StateView loading={loading && !data} error={error} onRetry={() => load()}>{data ? <>
        <View style={styles.panel}><Text style={styles.panelTitle}>Day plan · {dateString(date)}</Text>{plan ? <Text style={[styles.rowStatus, { color: statusTone(plan.status) }]}>{plan.status || 'Draft'}{canEdit ? ' · Editable' : ' · Locked'}</Text> : <Text style={styles.panelHint}>No day plan created yet</Text>}
          <Text style={styles.formLabel}>Start town</Text><ChoiceList value={townId} placeholder="Select start town" options={towns.map((item) => ({ id: item.town_id ?? item.id, name: item.town || item.name || item.label }))} onSelect={setTownId} disabled={!canEdit || saving} />
          <Text style={styles.formLabel}>Remarks</Text><TextInput value={remarks} onChangeText={setRemarks} editable={canEdit && !saving} multiline numberOfLines={3} placeholder="Enter remarks" placeholderTextColor={colors.muted} style={[styles.expenseInput, styles.expenseRemark]} />
          <Pressable disabled={!canEdit || saving} onPress={saveDraft} style={[styles.saveButton, (!canEdit || saving) && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Saving...' : 'Save day plan'}</Text></Pressable>
        </View>
        {plan ? <View style={styles.panel}><Text style={styles.panelTitle}>Field work actions</Text><View style={styles.fieldActionGrid}>
           <Pressable disabled={!data.planned_route_id} onPress={() => openChecklist({ routeId: data.planned_route_id, title: 'Listed Customer', legacyActions: true })} style={styles.fieldAction}><Text style={styles.fieldActionTitle}>Listed Customer</Text><Text style={styles.fieldActionText}>View customers and record activities</Text></Pressable>
           <Pressable onPress={() => setOtherRouteDrawer(true)} style={styles.fieldAction}><Text style={styles.fieldActionTitle}>Other Route</Text><Text style={styles.fieldActionText}>Select another route and save visits</Text></Pressable>
           <Pressable onPress={() => setUnlistedModal(true)} style={styles.fieldAction}><Text style={styles.fieldActionTitle}>Unlisted Customer</Text><Text style={styles.fieldActionText}>Review or add an unlisted customer</Text></Pressable>
            <Pressable onPress={() => setSummaryVisible(true)} disabled={saving} style={styles.fieldAction}><Text style={styles.fieldActionTitle}>Summary & Submit</Text><Text style={styles.fieldActionText}>{customers.length} customers · submit plan</Text></Pressable>
        </View><View style={styles.panelHeader}><Text style={styles.panelTitle}>Customers</Text><Text style={styles.panelHint}>{customers.length} selected</Text></View>
            {customers.map((customer, index) => { const isUnlisted = !customer.customer_id; const customerId = customer.customer_id || customer.unlisted_customer_id || customer.id; const openActivity = (type) => setActivity({ customer, isUnlisted, editable: canEdit, availabilityAllowed: !isUnlisted && hasCustomerAvailability(customer), routeId: customer.route_id || data.planned_route_id, activity: type }); return <View key={`${customerId || index}-${index}`} style={styles.listRow}><View style={styles.iconCircle}><Text style={styles.iconText}>C</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{customer.name || customer.customer_name || 'Customer'}</Text><Text style={styles.rowDetail}>{customer.customer_type || customer.type || 'Customer'} · Route {customer.route_id || '—'}</Text><View style={styles.fieldActivityActions}>{[['detailing', 'Detailing'], ['sample', 'Input'], ['pob', 'POB'], ...(!isUnlisted && hasCustomerAvailability(customer) ? [['availability', 'Availability']] : [])].map(([type, label]) => <Pressable key={type} onPress={() => openActivity(type)} style={[styles.fieldActivityChip, customer.activity_status?.[type] && styles.fieldActivityChipComplete]}><Text style={[styles.fieldActivityChipText, customer.activity_status?.[type] && styles.fieldActivityChipTextComplete]}>{label}</Text></Pressable>)}<Pressable disabled={!canEdit || isUnlisted} onPress={() => Alert.alert('Delete customer', `Remove ${customer.name || 'this customer'} from the day plan?`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { try { await authService.deleteDayPlanCustomer(plan.day_plan_id, customer.customer_id); await load(); } catch (requestError) { setError(requestError.message || 'Unable to delete the customer.'); } } }])} style={[styles.fieldActivityDelete, (!canEdit || isUnlisted) && styles.saveButtonDisabled]}><Text style={styles.fieldActivityDeleteText}>Delete</Text></Pressable></View></View><Text style={styles.rowStatus}>{isUnlisted ? 'Unlisted' : 'Route ' + customer.route_id}</Text></View>; })}
          <Pressable disabled={!canEdit} onPress={() => setUnlistedForm(true)} style={[styles.addOrderButton, !canEdit && styles.saveButtonDisabled]}><Text style={styles.addOrderButtonText}>+ Add unlisted customer</Text></Pressable>
        </View> : null}
      </> : null}</StateView>
    </ScrollView>
    {routeModal?.legacyActions ? <LegacyListedCustomerModal visible dayPlanId={plan?.day_plan_id} routeId={routeModal?.routeId} editable={canEdit} onOpenActivity={(customer, type) => { setRouteModal(null); setActivity({ customer, isUnlisted: false, editable: canEdit, availabilityAllowed: hasCustomerAvailability(customer), routeId: routeModal.routeId, activity: type }); }} onDeleted={() => { setRouteModal(null); load(); }} onClose={() => setRouteModal(null)} /> : <FieldWorkRouteModal visible={Boolean(routeModal)} routeId={routeModal?.routeId} routes={routeModal?.routes || routes} workWith={routeModal?.workWith} dayPlanId={plan?.day_plan_id} title={routeModal?.title} initialCustomers={routeModal?.customers} onSaved={() => { setRouteModal(null); load(); }} onClose={() => setRouteModal(null)} />}
    <OtherRouteDrawer visible={otherRouteDrawer} dayPlanId={plan?.day_plan_id} routes={routes} workWith={list(options?.work_with)} editable={canEdit} onSaved={() => { setOtherRouteDrawer(false); load(); }} onClose={() => setOtherRouteDrawer(false)} />
    <DayPlanActivityModal visible={Boolean(activity)} dayPlanId={plan?.day_plan_id} customer={activity?.customer} isUnlisted={activity?.isUnlisted} editable={activity?.editable} availabilityAllowed={activity?.availabilityAllowed} routeId={activity?.routeId} initialActivity={activity?.activity} onSaved={() => { setActivity(null); load(); }} onClose={() => setActivity(null)} />
    <UnlistedCustomerModal visible={unlistedModal} customers={unlisted} editable={canEdit} onAdd={() => { setUnlistedModal(false); setUnlistedForm(true); }} onClose={() => setUnlistedModal(false)} />
    <AddUnlistedCustomerModal visible={unlistedForm} dayPlanId={plan?.day_plan_id} options={options} editable={canEdit} onSaved={() => { setUnlistedForm(false); load(); }} onClose={() => setUnlistedForm(false)} />
    <DayPlanSummaryModal visible={summaryVisible} customers={customers} editable={canEdit} saving={saving} onSubmit={submit} onClose={() => setSummaryVisible(false)} />
  </ModuleShell>;
}

function OtherRouteDrawer({ visible, dayPlanId, routes, workWith, editable = true, onClose, onSaved }) {
  const [routeId, setRouteId] = useState(null);
  const [workWithId, setWorkWithId] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (!visible) return undefined; const timer = setTimeout(() => { setRouteId(null); setWorkWithId(null); setCustomers([]); setSelected([]); setError(''); }, 0); return () => clearTimeout(timer); }, [visible]);
  useEffect(() => { if (!visible || !dayPlanId || !routeId) return undefined; let active = true; const timer = setTimeout(() => { setLoading(true); setError(''); }, 0); authService.getDayPlanRouteCustomers(dayPlanId, routeId).then((response) => { if (!active) return; const next = list(response?.customers || response?.listed_customers); setCustomers(next); setSelected(next.filter((item) => item.selected).map((item) => item.customer_id || item.id)); }).catch((requestError) => active && setError(requestError.message || 'Unable to load route customers.')).finally(() => active && setLoading(false)); return () => { active = false; clearTimeout(timer); }; }, [visible, dayPlanId, routeId]);
  const toggle = (id) => setSelected((current) => current.some((item) => String(item) === String(id)) ? current.filter((item) => String(item) !== String(id)) : current.concat(id));
  const save = async () => { if (!dayPlanId || !routeId || !selected.length) { setError('Select a route and at least one customer.'); return; } setSaving(true); setError(''); try { await authService.addDayPlanVisits({ day_plan_id: dayPlanId, route_id: routeId, customer_ids: selected, work_with_ids: workWithId ? [workWithId] : [] }); onSaved?.(); } catch (requestError) { setError(requestError.message || 'Unable to save the other-route customers.'); } finally { setSaving(false); } };
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><View style={styles.drawerOverlay}><Pressable style={styles.drawerBackdrop} onPress={onClose} /><View style={styles.editorDrawerCard}><View style={styles.drawerHandle} /><View style={styles.drawerHeader}><View style={styles.drawerHeaderCopy}><Text style={styles.drawerTitle}>Add Customer</Text><Text style={styles.drawerSubtitle}>Other Route{editable ? '' : ' · Locked'}</Text></View><Pressable onPress={onClose} style={styles.drawerClose}><Text style={styles.drawerCloseText}>×</Text></Pressable></View><ScrollView contentContainerStyle={styles.drawerContent} keyboardShouldPersistTaps="handled"><ChoiceList label="Route" value={routeId} placeholder="Select route" options={routes.map((item) => ({ id: item.route_id || item.id, name: `Route ${item.route_id || item.id} · ${item.town || item.name || ''}` }))} onSelect={(value) => { setRouteId(value); setCustomers([]); setSelected([]); }} disabled={saving} /><ChoiceList label="Work with" value={workWithId} placeholder="Select work with" options={workWith.map((item) => ({ id: item.employee_id || item.id, name: item.name || item.employee_name }))} onSelect={setWorkWithId} disabled={saving} />{loading ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading customers...</Text></View> : routeId && customers.length ? <>{<Text style={styles.formSectionTitle}>Customers · select multiple</Text>}{customers.map((customer, index) => { const id = customer.customer_id || customer.id; const active = selected.some((item) => String(item) === String(id)); return <Pressable key={`${id || index}-${index}`} onPress={() => toggle(id)} style={[styles.listRow, active && styles.fieldActionActive]}><View style={styles.iconCircle}><Text style={styles.iconText}>{active ? '✓' : 'C'}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{customer.name || customer.customer_name || 'Customer'}</Text><Text style={styles.rowDetail}>{customer.customer_type || customer.type || ''}</Text></View><Text style={styles.rowStatus}>{active ? 'Selected' : 'Select'}</Text></Pressable>; })}</> : <Text style={styles.emptyText}>{routeId ? 'No customers found for this route.' : 'Select a route to load customers.'}</Text>}{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={!editable || saving || loading || !routeId || !selected.length} onPress={save} style={[styles.saveButton, (!editable || saving || loading || !routeId || !selected.length) && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{!editable ? 'Locked' : saving ? 'Saving...' : `Add ${selected.length} customer${selected.length === 1 ? '' : 's'}`}</Text></Pressable></ScrollView></View></View></Modal>;
}

function LegacyListedCustomerModal({ visible, dayPlanId, routeId, editable = true, onOpenActivity, onDeleted, onClose }) {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible || !dayPlanId || !routeId) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true); setError('');
      authService.getDayPlanRouteCustomers(dayPlanId, routeId)
        .then((response) => { if (active) setCustomers(list(response?.customers || response?.listed_customers).filter((customer) => !customer.selected)); })
        .catch((requestError) => active && setError(requestError.message || 'Unable to load listed customers.'))
        .finally(() => active && setLoading(false));
    }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [visible, dayPlanId, routeId]);

  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <View style={styles.formSurface}>
      <View style={styles.formHeader}>
        <View><Text style={styles.formTitle}>Listed Customer</Text><Text style={styles.formSubtitle}>Route {routeId} · Listed customers</Text></View>
        <Pressable onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>×</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.formContent}>
        {loading ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading customers...</Text></View> : null}
        {error ? <Text style={styles.formError}>{error}</Text> : null}
        {!loading && !error && !customers.length ? <Text style={styles.emptyText}>No listed customers found.</Text> : null}
        {customers.map((customer, index) => {
          const id = customer.customer_id || customer.id || index;
          const availability = hasCustomerAvailability(customer);
          const orderLabel = String(customer.order_type || '').toUpperCase() === 'S' ? 'SOB' : 'POB';
          return <View key={`${id}-${index}`} style={styles.legacyCustomerRow}>
            <View style={styles.rowMain}>
              <Text style={styles.rowTitle}>{customer.name || customer.customer_name || 'Customer'}</Text>
              <Text style={styles.rowDetail}>{customer.customer_type || customer.type || 'Customer'}</Text>
              <View style={styles.fieldActivityActions}>
                {[['detailing', 'Detailing'], ['sample', 'Input'], ['pob', orderLabel], ...(availability ? [['availability', 'Availability']] : [])].map(([type, label]) => <Pressable key={type} onPress={() => onOpenActivity?.(customer, type)} style={[styles.fieldActivityChip, customer.activity_status?.[type] && styles.fieldActivityChipComplete]}><Text style={[styles.fieldActivityChipText, customer.activity_status?.[type] && styles.fieldActivityChipTextComplete]}>{label}</Text></Pressable>)}
              </View>
            </View>
          </View>;
        })}
      </ScrollView>
    </View>
  </Modal>;
}

function FieldWorkRouteModal({ visible, routeId, routes, dayPlanId, title, initialCustomers, onClose, onSaved }) {
  const [selectedRoute, setSelectedRoute] = useState(routeId);
  const [customers, setCustomers] = useState(initialCustomers || []);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  useEffect(() => { const timer = setTimeout(() => { setSelectedRoute(routeId); setCustomers(initialCustomers || []); setSelected((initialCustomers || []).filter((item) => item.selected).map((item) => item.customer_id || item.id)); }, 0); return () => clearTimeout(timer); }, [routeId, initialCustomers]);
  useEffect(() => { if (!visible || !selectedRoute || !dayPlanId || initialCustomers) return undefined; let active = true; const timer = setTimeout(() => { setLoading(true); setError(''); }, 0); authService.getDayPlanRouteCustomers(dayPlanId, selectedRoute).then((response) => { if (!active) return; const next = list(response?.customers || response?.listed_customers); setCustomers(next); setSelected(next.filter((item) => item.selected).map((item) => item.customer_id || item.id)); }).catch((requestError) => active && setError(requestError.message || 'Unable to load customers.')).finally(() => active && setLoading(false)); return () => { active = false; clearTimeout(timer); }; }, [dayPlanId, selectedRoute, visible, initialCustomers]);
  const toggle = (id) => setSelected((current) => current.some((item) => String(item) === String(id)) ? current.filter((item) => String(item) !== String(id)) : current.concat(id));
  const save = async () => { if (!dayPlanId || !selectedRoute) return; setSaving(true); setError(''); try { await authService.addDayPlanVisits({ day_plan_id: dayPlanId, route_id: selectedRoute, customer_ids: selected }); onSaved?.(); } catch (requestError) { setError(requestError.message || 'Unable to save route customers.'); } finally { setSaving(false); } };
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><View style={styles.formSurface}><View style={styles.formHeader}><View><Text style={styles.formTitle}>{title || 'Customers'}</Text><Text style={styles.formSubtitle}>Select the visits for this day plan</Text></View><Pressable onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>×</Text></Pressable></View><ScrollView contentContainerStyle={styles.formContent}>{routes.length && !initialCustomers ? <ChoiceList label="Route" value={selectedRoute} placeholder="Select route" options={routes.map((item) => ({ id: item.route_id ?? item.id, name: (item.route_id ?? item.id) + ' · ' + (item.town || item.name || '') }))} onSelect={setSelectedRoute} /> : null}{loading ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading customers...</Text></View> : error ? <Text style={styles.formError}>{error}</Text> : customers.length ? customers.map((customer, index) => { const id = customer.customer_id || customer.id; const active = selected.some((item) => String(item) === String(id)); return <Pressable key={`${id || index}-${index}`} onPress={() => toggle(id)} style={[styles.listRow, active && styles.fieldActionActive]}><View style={styles.iconCircle}><Text style={styles.iconText}>{active ? '✓' : 'C'}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{customer.name || customer.customer_name || 'Customer'}</Text><Text style={styles.rowDetail}>{customer.customer_type || customer.type || 'Customer'}</Text></View><Text style={styles.rowStatus}>{active ? 'Selected' : 'Select'}</Text></Pressable>; }) : <Text style={styles.emptyText}>No customers found.</Text>}{error ? <Text style={styles.formError}>{error}</Text> : null}{!initialCustomers ? <Pressable disabled={saving || loading} onPress={save} style={[styles.saveButton, (saving || loading) && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Saving...' : `Save ${selected.length} visits`}</Text></Pressable> : null}</ScrollView></View></Modal>;
}

function DayPlanActivityModal({ visible, dayPlanId, customer, isUnlisted, editable = true, availabilityAllowed, routeId, initialActivity = 'detailing', onClose, onSaved }) {
  const { user } = useAuth();
  const [activity, setActivity] = useState('detailing');
  const [details, setDetails] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [freeQuantities, setFreeQuantities] = useState({});
  const [expandedCategories, setExpandedCategories] = useState({});
  const [workWithId, setWorkWithId] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [orderTo, setOrderTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const customerId = customer?.customer_id || customer?.id;
  const unlistedId = customer?.unlisted_customer_id || (isUnlisted ? customer?.id : null);

  useEffect(() => {
    if (!visible) return undefined;
    const timer = setTimeout(() => setActivity(initialActivity), 0);
    return () => clearTimeout(timer);
  }, [visible, initialActivity]);

  useEffect(() => {
    if (!visible || !dayPlanId || (!customerId && !unlistedId)) return undefined;
    let active = true;
    const timer = setTimeout(() => { setLoading(true); setError(''); }, 0);
    authService.getDayPlanCustomerActivity(dayPlanId, { ...(customerId ? { customer_id: customerId } : { unlisted_customer_id: unlistedId }), activity }).then((response) => {
      if (!active) return;
      const next = response || {};
      const selected = list(next.products);
      setDetails(next);
      setRemarks(next.remarks || '');
      setOrderTo(next.order_to || '');
      setWorkWithId(list(next.selected_work_with)[0] ?? null);
      setQuantities(Object.fromEntries(selected.map((item) => [String(item.product_id), String(item.quantity ?? '')])));
      setFreeQuantities(Object.fromEntries(selected.map((item) => [String(item.product_id), String(item.free_quantity ?? '')])));
      const firstCategory = list(next.catalogue)[0]?.category_id;
      setExpandedCategories(firstCategory == null ? {} : { [String(firstCategory)]: true });
    }).catch((requestError) => active && setError(requestError.message || 'Unable to load activity options.')).finally(() => active && setLoading(false));
    return () => { active = false; clearTimeout(timer); };
  }, [visible, dayPlanId, customerId, unlistedId, activity]);

  const activities = isUnlisted ? [['detailing', 'Detailing'], ['sample', 'Input'], ['pob', 'POB']] : [['detailing', 'Detailing'], ['sample', 'Input'], ['pob', 'POB'], ['availability', 'Availability']];
  const canUseAvailability = availabilityAllowed ?? hasCustomerAvailability(customer);
  const categories = list(details?.catalogue);
  const products = categories.flatMap((category) => list(category.products));
  const updateQuantity = (productId, value) => setQuantities((current) => ({ ...current, [productId]: value.replace(/[^0-9.]/g, '') }));
  const selectedProducts = products.filter((product) => {
    const quantity = Number(quantities[product.product_id] || 0);
    const freeQuantity = Number(freeQuantities[product.product_id] || 0);
    return activity === 'detailing' || activity === 'availability' ? Boolean(quantities[product.product_id]) : quantity > 0 || freeQuantity > 0;
  });
  const toggleProduct = (productId) => setQuantities((current) => ({ ...current, [productId]: current[productId] ? '' : '1' }));
  const save = async () => {
    const productItems = selectedProducts.map((product) => ({ product_id: product.product_id, quantity: Number(quantities[product.product_id] || 0), free_quantity: Number(freeQuantities[product.product_id] || 0) }));
    if (!productItems.length) { setError('Select at least one product.'); return; }
    setSaving(true); setError('');
    try {
      await authService.saveDayPlanCustomerActivity({ day_plan_id: dayPlanId, ...(customerId ? { customer_id: customerId } : { unlisted_customer_id: unlistedId }), route_id: routeId, activity, products: productItems, work_with_ids: activity === 'detailing' && workWithId ? [workWithId] : [], remarks, order_to: orderTo });
      void recordGpsEvent('on_demand', user, customerId || null);
      onSaved?.();
    } catch (requestError) { setError(requestError.message || 'Unable to save customer activity.'); } finally { setSaving(false); }
  };
  const workWithOptions = list(details?.work_with).map((item) => ({ id: item.employee_id || item.id, name: item.name || item.employee_name }));
  const renderProduct = (product) => {
    const selected = Boolean(quantities[product.product_id]);
    const showQuantity = activity === 'sample' || activity === 'pob';
    return <View key={String(product.product_id)} style={styles.activityProductRow}>
      <Pressable disabled={!editable} onPress={() => !showQuantity && toggleProduct(product.product_id)} style={styles.activityProductCopy}>
        <Text style={styles.formProductName}>{product.name || product.product_name}</Text>
        {activity === 'sample' ? <Text style={styles.formProductRate}>Balance: {product.balance ?? '-'}</Text> : activity === 'pob' ? <Text style={styles.formProductRate}>Rate: {money(product.rate)}</Text> : <Text style={styles.formProductRate}>Select for this visit</Text>}
      </Pressable>
      {showQuantity ? <><TextInput editable={editable} placeholder="Qty" placeholderTextColor={colors.muted} keyboardType="decimal-pad" value={String(quantities[product.product_id] || '')} onChangeText={(value) => updateQuantity(product.product_id, value)} style={[styles.quantityInput, !editable && styles.readOnlyInput]} />{activity === 'pob' ? <TextInput editable={editable} placeholder="Free" placeholderTextColor={colors.muted} keyboardType="decimal-pad" value={String(freeQuantities[product.product_id] || '')} onChangeText={(value) => setFreeQuantities((current) => ({ ...current, [product.product_id]: value.replace(/[^0-9.]/g, '') }))} style={[styles.quantityInput, !editable && styles.readOnlyInput]} /> : null}</> : <Pressable disabled={!editable} onPress={() => toggleProduct(product.product_id)} style={[styles.activityProductSelect, selected && styles.activityProductSelectActive, !editable && styles.activityProductSelectDisabled]}><Text style={styles.activityProductSelectText}>{selected ? '✓' : '○'}</Text></Pressable>}
    </View>;
  };
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><View style={styles.formSurface}><View style={styles.formHeader}><View><Text style={styles.formTitle}>{customer?.name || customer?.customer_name || 'Customer'}</Text><Text style={styles.formSubtitle}>Record day-plan activity{editable ? '' : ' · Locked'}</Text></View><Pressable onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>×</Text></Pressable></View><ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled"><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryChips}>{activities.map(([value, label]) => { const disabled = loading || (value === 'availability' && !canUseAvailability); return <Pressable key={value} disabled={disabled} onPress={() => setActivity(value)} style={[styles.categoryChip, activity === value && styles.categoryChipActive, disabled && value === 'availability' && styles.categoryChipDisabled]}><Text style={[styles.categoryChipText, activity === value && styles.categoryChipTextActive, disabled && value === 'availability' && styles.categoryChipTextDisabled]}>{label}</Text></Pressable>; })}</ScrollView>{loading ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading activity options...</Text></View> : <>{activity === 'detailing' ? <ChoiceList label="Work with" value={workWithId} placeholder="Please Select" options={workWithOptions} onSelect={setWorkWithId} disabled={!editable || saving} /> : null}{activity === 'pob' && !isUnlisted ? <ChoiceList label="Order to" value={orderTo} placeholder="Select order-to party" options={list(details?.order_to_options).map((item) => ({ id: item.id || item.value || item.name, name: item.name || item.label || item.value }))} onSelect={setOrderTo} disabled={!editable || saving} /> : null}{categories.length ? categories.map((category) => { const categoryId = String(category.category_id); const open = Boolean(expandedCategories[categoryId]); return <View key={categoryId} style={styles.activityCategory}><Pressable onPress={() => setExpandedCategories((current) => ({ ...current, [categoryId]: !current[categoryId] }))} style={styles.activityCategoryHeader}><Text style={styles.activityCategoryTitle}>{category.name}</Text><Text style={styles.activityCategoryChevron}>{open ? '⌃' : '⌄'}</Text></Pressable>{open ? list(category.products).map(renderProduct) : null}</View>; }) : <Text style={styles.emptyText}>No products are available for this activity.</Text>}<Text style={styles.formLabel}>Remarks</Text><TextInput value={remarks} onChangeText={setRemarks} editable={editable} multiline numberOfLines={3} placeholder="Remarks" placeholderTextColor={colors.muted} style={[styles.expenseInput, styles.expenseRemark, !editable && styles.readOnlyInput]} />{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={!editable || saving} onPress={save} style={[styles.saveButton, (!editable || saving) && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{!editable ? 'Locked' : saving ? 'Saving...' : 'Save activity'}</Text></Pressable></>}</ScrollView></View></Modal>;
}

function UnlistedCustomerModal({ visible, customers, editable = true, onAdd, onClose }) {
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <View style={styles.formSurface}>
      <View style={styles.formHeader}><View><Text style={styles.formTitle}>Unlisted Customer</Text><Text style={styles.formSubtitle}>Customers added for this day plan</Text></View><Pressable onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>×</Text></Pressable></View>
      <ScrollView contentContainerStyle={styles.formContent}>
       <Pressable disabled={!editable} onPress={onAdd} style={[styles.addCustomerButton, !editable && styles.saveButtonDisabled]}><Text style={styles.addCustomerButtonText}>{editable ? '＋ Add customer' : 'Locked'}</Text></Pressable>
        {customers.length ? customers.map((customer, index) => <View key={`${customer.unlisted_customer_id || customer.id || index}-${index}`} style={styles.legacyCustomerRow}><View style={styles.rowMain}><Text style={styles.rowTitle}>{customer.name || customer.customer_name || 'Customer'}</Text><Text style={styles.rowDetail}>{customer.customer_type || customer.type || 'Customer'}</Text><View style={styles.fieldActivityActions}>{[['detailing', 'Detailing'], ['sample', 'Input'], ['pob', 'POB']].map(([type, label]) => <Text key={type} style={styles.fieldActivityChipText}>{label}</Text>)}</View></View></View>) : <Text style={styles.emptyText}>No customers found.</Text>}
      </ScrollView>
    </View>
  </Modal>;
}

function DayPlanSummaryModal({ visible, customers, editable = true, saving, onSubmit, onClose }) {
  const confirmSubmit = () => Alert.alert('Submit day plan?', 'Do you want to submit this day plan for authorization?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Submit', onPress: onSubmit }]);
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <View style={styles.formSurface}>
      <View style={styles.formHeader}><View><Text style={styles.formTitle}>Summary</Text><Text style={styles.formSubtitle}>Review customer POB before submitting</Text></View><Pressable onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>×</Text></Pressable></View>
      <ScrollView contentContainerStyle={styles.formContent}>
        <View style={styles.summaryTable}>
          <View style={styles.summaryTableHeader}><Text style={[styles.summaryTableCell, styles.summaryIndexCell]}>#</Text><Text style={[styles.summaryTableCell, styles.summaryCustomerCell]}>Customer</Text><Text style={[styles.summaryTableCell, styles.summaryPobCell]}>POB</Text></View>
          {customers.length ? customers.map((customer, index) => <View key={`${customer.customer_id || customer.unlisted_customer_id || customer.id || index}-${index}`} style={styles.summaryTableRow}><Text style={[styles.summaryTableCell, styles.summaryIndexCell]}>{index + 1}</Text><Text style={[styles.summaryTableCell, styles.summaryCustomerCell]}>{customer.name || customer.customer_name || 'Customer'}</Text><Text style={[styles.summaryTableCell, styles.summaryPobCell]}>{Number(customer.total_pob || customer.totalPob || 0).toFixed(2)}</Text></View>) : <Text style={styles.emptyText}>No customers selected.</Text>}
        </View>
        <Pressable disabled={!editable || saving || !customers.length} onPress={confirmSubmit} style={[styles.saveButton, (!editable || saving || !customers.length) && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{!editable ? 'Locked' : saving ? 'Submitting...' : 'Submit'}</Text></Pressable>
      </ScrollView>
    </View>
  </Modal>;
}

function AddUnlistedCustomerModal({ visible, dayPlanId, options, onClose, onSaved }) {
  const [typeId, setTypeId] = useState(null);
  const [name, setName] = useState('');
  const [qualification, setQualification] = useState('');
  const [phone, setPhone] = useState('');
  const [place, setPlace] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const raw = options?.options || options || {};
  const types = list(raw.customer_types || options?.customer_types).map((item) => ({ id: item.id || item.customer_type_id || item.CTYP_ID, name: item.name || item.description || item.CTYP_DESC }));
  const qualifications = list(raw.qualifications || options?.qualifications).map((item) => {
    const value = typeof item === 'string' ? item : item.id || item.name || item.description || item.QUA_DESC;
    return { id: value, name: value };
  });
  const previousCustomers = list(raw.previous_unlisted_customers || options?.previous_unlisted_customers);
  const customerName = (item) => item?.name || item?.customer_name || item?.CUST_NAME || '';
  const customerQualification = (item) => String(item?.qualification ?? item?.QUALIFICATION ?? item?.qualification_name ?? item?.QUA_DESC ?? '').trim();
  const customerOptions = previousCustomers.length ? previousCustomers.map((item) => ({ id: customerName(item), name: customerName(item) })) : list(raw.previous_unlisted_names || options?.previous_unlisted_names).map((item) => ({ id: item, name: item }));
  const selectedCustomer = previousCustomers.find((item) => customerName(item) === name);
  const selectedQualification = customerQualification(selectedCustomer);
  const qualificationOptions = selectedQualification && !qualifications.some((item) => String(item.id).trim().toLowerCase() === selectedQualification.toLowerCase())
    ? [...qualifications, { id: selectedQualification, name: selectedQualification }]
    : qualifications;
  useEffect(() => { if (!visible) return undefined; const timer = setTimeout(() => { setTypeId(null); setName(''); setQualification(''); setPhone(''); setPlace(''); setError(''); }, 0); return () => clearTimeout(timer); }, [visible]);
  const chooseCustomer = (value) => { const customer = previousCustomers.find((item) => customerName(item) === value); setName(value || ''); setTypeId(customer?.customer_type_id || customer?.cust_type_id || customer?.CUST_TYPE || null); setQualification(customerQualification(customer)); setPhone(customer?.phone || customer?.PHONE || ''); setPlace(customer?.place || customer?.address || customer?.ADDRESS || ''); };
  const save = async () => { if (!dayPlanId || !typeId || !name.trim()) { setError('Customer type and name are required.'); return; } setSaving(true); setError(''); try { await authService.addDayPlanUnlistedCustomer({ day_plan_id: dayPlanId, customer_type_id: typeId, name: name.trim(), qualification, phone, place }); onSaved?.(); } catch (requestError) { setError(requestError.message || 'Unable to add the unlisted customer.'); } finally { setSaving(false); } };
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><View style={styles.formSurface}><View style={styles.formHeader}><View><Text style={styles.formTitle}>Unlisted Customers Add</Text><Text style={styles.formSubtitle}>Add a customer outside the selected route</Text></View><Pressable onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>×</Text></Pressable></View><ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled"><ChoiceList label="Customer Name" value={name} placeholder="Please Select" options={customerOptions} onSelect={chooseCustomer} disabled={saving} /><ChoiceList label="Customer Type" value={typeId} placeholder="Please Select" options={types} onSelect={setTypeId} disabled={saving || Boolean(selectedCustomer)} /><ChoiceList label="Qualification" value={qualification} placeholder="Please Select" options={qualificationOptions} onSelect={setQualification} disabled={saving} /><Text style={styles.formLabel}>Phone</Text><TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Phone" placeholderTextColor={colors.muted} style={styles.expenseInput} /><Text style={styles.formLabel}>Place</Text><TextInput value={place} onChangeText={setPlace} placeholder="Place" placeholderTextColor={colors.muted} style={styles.expenseInput} />{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving} onPress={save} style={[styles.saveButton, saving && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Submitting...' : 'Submit'}</Text></Pressable></ScrollView></View></Modal>;
}

/* eslint-disable no-unused-vars */
function LegacyAddUnlistedCustomerModal({ visible, dayPlanId, options, onClose, onSaved }) {
  const [typeId, setTypeId] = useState(null); const [name, setName] = useState(''); const [qualification, setQualification] = useState(''); const [phone, setPhone] = useState(''); const [place, setPlace] = useState(''); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const raw = options?.options || options || {};
  const types = list(raw.customer_types || options?.customer_types).map((item) => ({ id: item.id || item.customer_type_id || item.CTYP_ID, name: item.name || item.description || item.CTYP_DESC }));
  const qualifications = list(raw.qualifications || options?.qualifications).map((item) => ({ id: item.id || item.name || item.QUA_DESC, name: item.name || item.description || item.QUA_DESC }));
  const previousCustomers = list(raw.previous_unlisted_customers || options?.previous_unlisted_customers);
  const customerOptions = previousCustomers.length ? previousCustomers.map((item) => ({ id: item.name || item.customer_name, name: item.name || item.customer_name })) : list(raw.previous_unlisted_names || options?.previous_unlisted_names).map((item) => ({ id: item, name: item }));
  const selectedCustomer = previousCustomers.find((item) => (item.name || item.customer_name) === name);
  useEffect(() => { if (!visible) return undefined; const timer = setTimeout(() => { setTypeId(null); setName(''); setQualification(''); setPhone(''); setPlace(''); setError(''); }, 0); return () => clearTimeout(timer); }, [visible]);
  const chooseCustomer = (value) => { const customer = previousCustomers.find((item) => (item.name || item.customer_name) === value); setName(value || ''); setTypeId(customer?.customer_type_id || customer?.cust_type_id || null); setQualification(customer?.qualification || ''); setPhone(customer?.phone || ''); setPlace(customer?.place || customer?.address || ''); };
  const save = async () => { if (!dayPlanId || !typeId || !name.trim()) { setError('Customer type and name are required.'); return; } setSaving(true); setError(''); try { await authService.addDayPlanUnlistedCustomer({ day_plan_id: dayPlanId, customer_type_id: typeId, name: name.trim(), qualification, phone, place }); onSaved?.(); } catch (requestError) { setError(requestError.message || 'Unable to add the unlisted customer.'); } finally { setSaving(false); } };
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><View style={styles.formSurface}><View style={styles.formHeader}><View><Text style={styles.formTitle}>Add unlisted customer</Text><Text style={styles.formSubtitle}>Add a customer outside the selected route</Text></View><Pressable onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>×</Text></Pressable></View><ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled"><ChoiceList label="Customer type" value={typeId} placeholder="Select customer type" options={types} onSelect={setTypeId} disabled={saving} /><Text style={styles.formLabel}>Customer name</Text><TextInput value={name} onChangeText={setName} placeholder="Customer name" placeholderTextColor={colors.muted} style={styles.expenseInput} /><ChoiceList label="Qualification" value={qualification} placeholder="Select qualification" options={qualifications} onSelect={setQualification} disabled={saving} /><Text style={styles.formLabel}>Phone</Text><TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Phone" placeholderTextColor={colors.muted} style={styles.expenseInput} /><Text style={styles.formLabel}>Place</Text><TextInput value={place} onChangeText={setPlace} placeholder="Place" placeholderTextColor={colors.muted} style={styles.expenseInput} />{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving} onPress={save} style={[styles.saveButton, saving && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Saving...' : 'Add customer'}</Text></Pressable></ScrollView></View></Modal>;
}

/* eslint-enable no-unused-vars */

export function NonFieldActivityScreen() {
  const { nonReportingDate } = useAppContext();
  const [data, setData] = useState(null); const [options, setOptions] = useState(null); const [filter, setFilter] = useState('All'); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [formVisible, setFormVisible] = useState(false); const [editing, setEditing] = useState(null);
  const load = useCallback(async () => { setLoading(true); setError(''); try { const [activities, activityOptions] = await Promise.all([authService.getNonFieldActivities(), authService.getNonFieldActivityOptions()]); setData(activities || {}); setOptions(activityOptions || {}); } catch (requestError) { setError(requestError.message || 'Unable to load non-field activities.'); } finally { setLoading(false); } }, []);
  useEffect(() => { const timer = setTimeout(() => load(), 0); return () => clearTimeout(timer); }, [load]);
  const activities = list(data?.activities); const visible = activities.filter((item) => filter === 'All' || String(item.status || '').toLowerCase() === filter.toLowerCase()); const pending = activities.filter((item) => String(item.status_code || item.statusCode).toUpperCase() === 'T').length; const confirmed = activities.filter((item) => String(item.status_code || item.statusCode).toUpperCase() === 'A').length;
  return <ModuleShell title="Non-field Activity" subtitle="Submit and review non-field work."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><StateView loading={loading && !data} error={error} onRetry={load}>{data ? <><View style={styles.summaryRow}><SummaryCard label="Submissions" value={activities.length} detail="Last 3 months" /><SummaryCard label="Pending" value={pending} detail="Awaiting approval" tone="green" /><SummaryCard label="Confirmed" value={confirmed} detail="Approved activities" tone="purple" /></View><View style={styles.toolbar}><Text style={styles.panelTitle}>Activity history</Text><Pressable onPress={() => { setEditing(null); setFormVisible(true); }} style={styles.addOrderButton}><Text style={styles.addOrderButtonText}>+ New activity</Text></Pressable></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>{['All', 'Pending', 'Confirmed', 'Rejected'].map((item) => <Pressable key={item} onPress={() => setFilter(item)} style={[styles.filterChip, filter === item && styles.filterChipActive]}><Text style={[styles.filterChipText, filter === item && styles.filterChipTextActive]}>{item}</Text></Pressable>)}</ScrollView><View style={styles.panel}>{visible.length ? visible.map((activity, index) => <Pressable key={(activity.id || activity.activity_id || index) + '-' + index} onPress={() => { if (String(activity.status_code || activity.statusCode).toUpperCase() === 'X') { setEditing(activity); setFormVisible(true); } }} style={styles.listRow}><View style={styles.iconCircle}><Text style={styles.iconText}>N</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{activity.activity || activity.activity_description || activity.activity_type || 'Non-field activity'}</Text><Text style={styles.rowDetail}>{displayOrderDate(activity.date || activity.activity_date)}{activity.remarks ? ' · ' + activity.remarks : ''}</Text></View><Text style={[styles.rowStatus, { color: statusTone(activity.status) }]}>{activity.status || 'Pending'}</Text></Pressable>) : <Text style={styles.emptyText}>No activities match this status.</Text>}</View></> : null}</StateView></ScrollView><NonFieldActivityForm visible={formVisible} record={editing} initialDate={reportingDate(nonReportingDate)} options={options} onClose={() => setFormVisible(false)} onSaved={() => { setFormVisible(false); load(); }} /></ModuleShell>;
}

// Kept as a compatibility reference for the previous full-screen implementation.
// eslint-disable-next-line no-unused-vars
function LegacyNonFieldActivityForm({ visible, record, options, onClose, onSaved }) {
  const { user } = useAuth();
  const [date, setDate] = useState(dateString(new Date())); const [activityType, setActivityType] = useState(null); const [remarks, setRemarks] = useState(''); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const activityOptions = list(options?.activities || options?.activity_types || options).map((item) => {
    const id = item.code || item.activity_type || item.ACT_TYPE || item.id;
    const name = item.description || item.activity_description || item.activity || item.name || item.label || item.ACT_DESC || id;
    return { id, name: String(name || id || '') };
  }).filter((item) => item.id != null && item.name);
  useEffect(() => { if (!visible) return undefined; const timer = setTimeout(() => { setDate(record?.date || record?.activity_date || dateString(new Date())); setActivityType(record?.activity_type || record?.activityType || null); setRemarks(record?.remarks || ''); setError(''); }, 0); return () => clearTimeout(timer); }, [record, visible]);
  const save = async () => { if (!activityType) { setError('Select an activity type.'); return; } if (!remarks.trim()) { setError('Enter remarks.'); return; } setSaving(true); setError(''); try { await authService.saveNonFieldActivity({ date, activity_type: activityType, remarks: remarks.trim(), ...(record?.id || record?.activity_id ? { activity_id: record.id || record.activity_id } : {}) }); void recordGpsEvent('on_demand', user); onSaved(); } catch (requestError) { setError(requestError.message || 'Unable to submit activity.'); } finally { setSaving(false); } };
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><View style={styles.formSurface}><View style={styles.formHeader}><View><Text style={styles.formTitle}>{record ? 'Resubmit activity' : 'New activity'}</Text><Text style={styles.formSubtitle}>Submit for manager authorisation</Text></View><Pressable onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>×</Text></Pressable></View><ScrollView contentContainerStyle={styles.formContent}><View style={styles.formCard}><Text style={styles.formLabel}>Date</Text><TextInput value={date} editable={false} style={[styles.expenseInput, styles.readOnlyInput]} /><ChoiceList label="Activity type" value={activityType} placeholder="Select activity" options={activityOptions} onSelect={setActivityType} disabled={saving} /><Text style={styles.formLabel}>Remarks</Text><TextInput value={remarks} onChangeText={setRemarks} maxLength={500} multiline numberOfLines={4} placeholder="Enter remarks" placeholderTextColor={colors.muted} style={[styles.expenseInput, styles.expenseRemark]} />{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving} onPress={save} style={[styles.saveButton, saving && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Submitting...' : 'Save and send for authorisation'}</Text></Pressable></View></ScrollView></View></Modal>;
}

function NonFieldActivityForm({ visible, record, initialDate, options, onClose, onSaved }) {
  const { user } = useAuth();
  const [date, setDate] = useState(dateString(new Date()));
  const [activityType, setActivityType] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const rawOptions = Array.isArray(options) ? options : options?.activities || options?.activity_types || [];
  const activityOptions = list(rawOptions).map((item) => {
    const id = item.code || item.activity_type || item.ACT_TYPE || item.id;
    const name = item.description || item.activity_description || item.activity || item.name || item.label || item.ACT_DESC || id;
    return { id, name: String(name || id || '') };
  }).filter((item) => item.id != null && item.name);

  useEffect(() => {
    if (!visible) return undefined;
    const timer = setTimeout(() => {
      setDate(record?.date || record?.activity_date || initialDate || dateString(new Date()));
      setActivityType(record?.activity_type || record?.activityType || null);
      setRemarks(record?.remarks || '');
      setError('');
    }, 0);
    return () => clearTimeout(timer);
  }, [initialDate, record, visible]);

  const save = async () => {
    if (!activityType) { setError('Select an activity type.'); return; }
    if (!remarks.trim()) { setError('Enter remarks.'); return; }
    setSaving(true);
    setError('');
    try {
      await authService.saveNonFieldActivity({ date, activity_type: activityType, remarks: remarks.trim(), ...(record?.id || record?.activity_id ? { activity_id: record.id || record.activity_id } : {}) });
      void recordGpsEvent('on_demand', user);
      onSaved();
    } catch (requestError) {
      setError(requestError.message || 'Unable to submit activity.');
    } finally {
      setSaving(false);
    }
  };

  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <View style={styles.drawerOverlay}>
      <Pressable style={styles.drawerBackdrop} onPress={onClose} />
      <View style={styles.editorDrawerCard}>
        <View style={styles.drawerHandle} />
        <View style={styles.drawerHeader}>
          <View style={styles.drawerHeaderCopy}><Text style={styles.drawerTitle}>{record ? 'Resubmit activity' : 'New activity'}</Text><Text style={styles.drawerSubtitle}>Submit for manager authorisation</Text></View>
          <Pressable accessibilityLabel="Close activity form" onPress={onClose} style={styles.drawerClose}><Text style={styles.drawerCloseText}>×</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.drawerContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.formLabel}>Date</Text>
          <TextInput value={date} editable={false} style={[styles.expenseInput, styles.readOnlyInput]} />
          <ChoiceList label="Activity type" value={activityType} placeholder="Select activity" options={activityOptions} onSelect={setActivityType} disabled={saving} />
          <Text style={styles.formLabel}>Remarks</Text>
          <TextInput value={remarks} onChangeText={setRemarks} maxLength={500} multiline numberOfLines={4} placeholder="Enter remarks" placeholderTextColor={colors.muted} style={[styles.expenseInput, styles.expenseRemark]} />
          {error ? <Text style={styles.formError}>{error}</Text> : null}
          <Pressable disabled={saving} onPress={save} style={[styles.saveButton, styles.drawerSaveButton, saving && styles.saveButtonDisabled]}><Text style={styles.drawerSaveButtonText}>{saving ? 'Submitting...' : 'Save and send for authorisation'}</Text></Pressable>
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

export function NonReportingScreen() {
  const { nonReportingDate, setActiveRoute } = useAppContext();
  const date = reportingDate(nonReportingDate); const [remarks, setRemarks] = useState(''); const [requests, setRequests] = useState([]); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const load = useCallback(async () => { try { const response = await authService.getDayPlanOpenRequests(); setRequests(list(response?.requests || response)); } catch { setRequests([]); } }, []);
  useEffect(() => { const timer = setTimeout(() => load(), 0); return () => clearTimeout(timer); }, [load]);
  const submit = async () => { if (!remarks.trim()) { setError('Please enter a remark.'); return; } setSaving(true); setError(''); try { await authService.saveDayPlanOpenRequest({ date, remarks: remarks.trim() }); await load(); Alert.alert('Request submitted', 'Delayed reporting request sent for authorization.'); setRemarks(''); } catch (requestError) { setError(requestError.message || 'Unable to submit reporting request.'); } finally { setSaving(false); } };
  return <ModuleShell title="Non-Reporting" subtitle={`Selected date: ${displayOrderDate(date)}`}><ScrollView contentContainerStyle={styles.page}><View style={styles.panel}><Text style={styles.panelTitle}>Choose an action</Text><Pressable onPress={() => setActiveRoute('leaves')} style={styles.optionRow}><Text style={styles.optionTitle}>Leave</Text><Text style={styles.optionDetail}>Apply leave for {displayOrderDate(date)}</Text></Pressable><Pressable onPress={() => setActiveRoute('non-field-work')} style={styles.optionRow}><Text style={styles.optionTitle}>Non-field Work</Text><Text style={styles.optionDetail}>Submit non-field work for {displayOrderDate(date)}</Text></Pressable><Pressable onPress={() => setActiveRoute('delayed-reporting')} style={styles.optionRow}><Text style={styles.optionTitle}>Delayed Reporting</Text><Text style={styles.optionDetail}>Send a request to your manager / NSM</Text></Pressable></View><View style={styles.panel}><Text style={styles.panelTitle}>Delayed Reporting Request</Text><Text style={styles.rowDetail}>Date: {displayOrderDate(date)}</Text><TextInput value={remarks} onChangeText={setRemarks} maxLength={500} multiline numberOfLines={4} placeholder="Enter a remark" placeholderTextColor={colors.muted} style={[styles.expenseInput, styles.expenseRemark]} />{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving} onPress={submit} style={[styles.saveButton, saving && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Submitting...' : 'Save and send for authorisation'}</Text></Pressable></View><View style={styles.panel}><Text style={styles.panelTitle}>Previous delayed reporting requests</Text>{requests.length ? requests.map((item, index) => { const itemDate = item.date || item.delay_date || item.day_date || item.DAY_DATE; const itemRemark = item.remarks || item.remark || item.REMARK; const itemStatus = item.status || item.request_status || item.STATUS; return <View key={`${item.id || item.request_id || item.ID || index}-${index}`} style={styles.listRow}><View style={styles.rowMain}><Text style={styles.rowTitle}>{displayOrderDate(itemDate)}</Text><Text style={styles.rowDetail}>{itemRemark || 'No remark'}</Text></View><Text style={styles.rowStatus}>{itemStatus || 'Pending'}</Text></View>; }) : <Text style={styles.emptyText}>No delayed reporting requests found.</Text>}</View></ScrollView></ModuleShell>;
}

export function DelayedReportingScreen() {
  const { nonReportingDate } = useAppContext();
  const date = reportingDate(nonReportingDate);
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    if (!remarks.trim()) { setError('Please enter a remark.'); return; }
    setSaving(true); setError('');
    try {
      await authService.saveDayPlanOpenRequest({ date, remarks: remarks.trim() });
      Alert.alert('Request submitted', 'Delayed reporting request sent for authorization.');
      setRemarks('');
    } catch (requestError) {
      setError(requestError.message || 'Unable to submit reporting request.');
    } finally { setSaving(false); }
  };
  return <ModuleShell title="Delayed Dayplan" subtitle={displayOrderDate(date)}><ScrollView contentContainerStyle={styles.page}><View style={styles.panel}><Text style={styles.formLabel}>Remarks</Text><TextInput value={remarks} onChangeText={setRemarks} maxLength={500} multiline numberOfLines={5} placeholder="Enter a remark" placeholderTextColor={colors.muted} style={[styles.expenseInput, styles.expenseRemark]} />{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving} onPress={submit} style={[styles.saveButton, saving && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Saving...' : 'Save and send for authorisation'}</Text></Pressable></View></ScrollView></ModuleShell>;
}

export function LegacyExpensesScreen() {
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const load = async () => { setLoading(true); setError(''); try { setData(await authService.getExpenses()); } catch (e) { setError(e.message || 'Unable to load expenses.'); } finally { setLoading(false); } };
  useEffect(() => { const request = setTimeout(load, 0); return () => clearTimeout(request); }, []);
  const months = list(data?.months); const current = months.find((month) => month.is_current) || months[0];
  return <ModuleShell title="Expenses" subtitle="Review monthly expense activity and totals."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><StateView loading={loading && !data} error={error} onRetry={load}>{current ? <><View style={styles.summaryRow}><SummaryCard label="Current total" value={money(current.total)} detail={current.label} tone="green" /><SummaryCard label="Entries" value={current.items?.length || 0} detail="Expense items" /><SummaryCard label="Status" value={current.status || 'Submitted'} detail="Current month" tone="purple" /></View><View style={styles.panel}><Text style={styles.panelTitle}>{current.label}</Text>{list(current.items).length ? current.items.map((item, index) => <View key={`${item.type}-${index}`} style={styles.listRow}><View style={styles.iconCircle}><Text style={styles.iconText}>₹</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{item.type}</Text><Text style={styles.rowDetail}>{item.remark || 'No remark added'}</Text></View><Text style={styles.amount}>{money(item.amount)}</Text></View>) : <Text style={styles.emptyText}>No expenses recorded for this month.</Text>}</View><View style={styles.panel}><Text style={styles.panelTitle}>Previous months</Text>{months.slice(1).map((month) => <View key={month.month} style={styles.listRow}><View style={styles.rowMain}><Text style={styles.rowTitle}>{month.label}</Text><Text style={styles.rowDetail}>{month.status}</Text></View><Text style={styles.amount}>{money(month.total)}</Text></View>)}</View></> : <View style={styles.emptyPanel}><Text style={styles.emptyText}>No expense history returned.</Text></View>}</StateView></ScrollView></ModuleShell>;
}

function expenseTypeOptions(data) {
  const values = data?.expense_types || data?.expenseTypes || data?.expense_options || data?.options?.expenses;
  if (!Array.isArray(values)) return [];
  return values.map((item) => typeof item === 'string' ? ({ id: item, name: item }) : ({ id: item.id ?? item.expense_id ?? item.exp_id ?? item.value, name: item.name || item.label || item.expense_name || item.exp_desc || 'Expense' }));
}

function expenseDateOptions(month, record) {
  const monthValue = String(month?.month || '');
  const todayKey = monthKey(new Date());
  if (monthValue === todayKey) {
    const today = dateString(new Date());
    return [{ id: today, name: displayOrderDate(today) }];
  }
  const availableValues = list(month?.available_dates);
  const usedDates = new Set(list(month?.items).filter((item) => item?.source === 'daily').map((item) => String(item.date || item.ason_date || item.expense_date || '').slice(0, 10)).filter(Boolean));
  const fallbackValues = [];
  const parsedMonth = /^\d{4}-(\d{2})$/.exec(monthValue);
  if (!availableValues.length && parsedMonth) {
    const year = Number(monthValue.slice(0, 4));
    const monthNumber = Number(parsedMonth[1]);
    const daysInMonth = new Date(year, monthNumber, 0).getDate();
    const firstSelectableDay = Math.max(1, daysInMonth - 6);
    for (let day = firstSelectableDay; day <= daysInMonth; day += 1) {
      const value = `${year}-${String(monthNumber).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (!usedDates.has(value)) fallbackValues.push(value);
    }
  }
  const historicalStart = parsedMonth ? new Date(Number(monthValue.slice(0, 4)), Number(parsedMonth[1]) - 1, Math.max(1, new Date(Number(monthValue.slice(0, 4)), Number(parsedMonth[1]), 0).getDate() - 6)) : null;
  const filteredAvailable = (historicalStart ? availableValues.filter((value) => new Date(`${String(value).slice(0, 10)}T00:00:00`) >= historicalStart) : availableValues).filter((value) => !usedDates.has(String(value).slice(0, 10)));
  const available = (filteredAvailable.length ? filteredAvailable : fallbackValues).map((value) => ({ id: String(value), name: displayOrderDate(value) }));
  const recordDate = record?.date || record?.ason_date || record?.expense_date;
  if (recordDate && !available.some((item) => item.id === String(recordDate))) available.unshift({ id: String(recordDate), name: displayOrderDate(recordDate) });
  return available;
}

function ExpenseFormCard({ month, data, record, onBack, onCancel, onSaved }) {
  const types = useMemo(() => expenseTypeOptions(data), [data]);
  const dates = useMemo(() => expenseDateOptions(month, record), [month, record]);
  const recordType = record?.expense_id ?? record?.exp_id ?? null;
  const [expenseDate, setExpenseDate] = useState(() => record?.date || record?.ason_date || record?.expense_date || dates[0]?.id || null);
  const [expenseType, setExpenseType] = useState(() => recordType == null ? null : types.find((item) => String(item.id) === String(recordType)) || null);
  const [amount, setAmount] = useState(() => record?.amount == null ? '' : String(record.amount));
  const [remark, setRemark] = useState(() => record?.remark || record?.remarks || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    const numericAmount = Number(amount);
    if (!expenseDate) { setError('Select an expense date.'); return; }
    if (!expenseType || !Number.isFinite(numericAmount) || numericAmount <= 0) { setError('Select an expense name and enter a valid amount.'); return; }
    setSaving(true);
    setError('');
    try {
      await authService.saveExpense({
        ...(record?.id && record.source === 'daily' ? { daily_expense_id: record.id } : {}),
        ason_date: expenseDate,
        date: expenseDate,
        expense_id: expenseType.id,
        amount: numericAmount,
        remark: remark.trim(),
      });
      onSaved();
    } catch (requestError) {
      if (requestError.status >= 500) {
        setError('The server could not save this expense. Please try again or contact support if it continues.');
      } else {
        setError(requestError.message || 'Unable to save the expense.');
      }
      console.warn('[EXPENSE SAVE FAILED]', {
        status: requestError.status || null,
        code: requestError.code || null,
        message: requestError.message || 'Unknown expense save error',
      });
    } finally {
      setSaving(false);
    }
  };

  return <View style={styles.expenseFormCard}><View style={styles.expenseFormHeader}><Pressable accessibilityRole="button" accessibilityLabel="Back to expenses" onPress={onBack} style={styles.expenseBackButton}><Text style={styles.expenseBackText}>‹</Text></Pressable><View style={styles.expenseFormHeaderCopy}><Text style={styles.formTitle}>{record ? 'Edit Expense' : 'Add Expense'}</Text><Text style={styles.formSubtitle}>{month?.label || 'Expense period'}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Cancel expense" onPress={onCancel} style={styles.expenseCancelButton}><Text style={styles.expenseCancelText}>Cancel</Text></Pressable></View>
       <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled"><View style={styles.formCard}><Text style={styles.formSectionTitle}>Expense details</Text><ChoiceList label="Date" value={expenseDate} placeholder={dates.length ? 'Select date' : 'No dates available'} options={dates} onSelect={setExpenseDate} disabled={saving || !dates.length} /><ChoiceList label="Expense name" value={expenseType?.id} placeholder={types.length ? 'Select expense' : 'No expense types available'} options={types} onSelect={(value) => setExpenseType(types.find((item) => String(item.id) === String(value)) || null)} disabled={saving || !types.length} /><Text style={styles.formLabel}>Amount</Text><TextInput value={amount} onChangeText={setAmount} placeholder="Enter amount" placeholderTextColor={colors.muted} keyboardType="decimal-pad" style={styles.expenseInput} /><Text style={styles.formLabel}>Remark</Text><TextInput value={remark} onChangeText={setRemark} maxLength={99} placeholder="Enter remark" placeholderTextColor={colors.muted} multiline numberOfLines={4} style={[styles.expenseInput, styles.expenseRemark]} />{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving || !types.length} onPress={save} style={[styles.saveButton, (saving || !types.length) && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Saving...' : 'Save and Send for Authorization'}</Text></Pressable></View></ScrollView>
    </View>;
}

export function ExpensesScreen() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [formVisible, setFormVisible] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setData(await authService.getExpenses());
    } catch (requestError) {
      setError(requestError.message || 'Unable to load expenses.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    const request = setTimeout(load, 0);
    return () => clearTimeout(request);
  }, []);

  const months = list(data?.months);
  const current = months.find((month) => month.is_current || month.isCurrent) || months[0];
  const selected = months.find((month) => String(month.month) === String(selectedMonth));
  const activeMonth = selected || current;
  const historicalMonths = months.filter((month) => month !== current);
  const items = list(activeMonth?.items);

  return <ModuleShell title="Expenses" subtitle="Review monthly expense activity and totals."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><StateView loading={loading && !data} error={error} onRetry={load}>{activeMonth ? <>
    <View style={styles.summaryRow}><SummaryCard label="Expense total" value={money(activeMonth.total)} detail={activeMonth.label} tone="green" /><SummaryCard label="Entries" value={items.length} detail="Expense items" /><SummaryCard label="Status" value={activeMonth.status || 'Submitted'} detail={selected ? 'Selected month' : 'Current month'} tone="purple" /></View>
     {formVisible ? <ExpenseFormCard month={activeMonth} data={data} record={editingExpense} onBack={() => setFormVisible(false)} onCancel={() => setFormVisible(false)} onSaved={() => { setFormVisible(false); setEditingExpense(null); load(); }} /> : <><View style={styles.panel}><View style={styles.panelHeader}><Text style={styles.panelTitle}>{activeMonth.label}</Text><View style={styles.expenseHeaderActions}>{selected ? <Pressable accessibilityRole="button" onPress={() => setSelectedMonth(null)} style={styles.currentMonthButton}><Text style={styles.currentMonthButtonText}>Back to current month ({current?.label || 'current'})</Text></Pressable> : null}<Pressable accessibilityRole="button" onPress={() => { setEditingExpense(null); setFormVisible(true); }} style={styles.addExpenseButton}><Text style={styles.addExpenseButtonText}>+ Add expense</Text></Pressable></View></View>{items.length ? items.map((item, index) => <Pressable key={`${item.type || item.expense_name || index}-${index}`} disabled={item.source !== 'daily'} onPress={() => { setEditingExpense(item); setFormVisible(true); }} style={styles.listRow}><View style={styles.iconCircle}><Text style={styles.iconText}>{'\u20B9'}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{item.type || item.expense_name || 'Expense'}</Text><Text style={styles.rowDetail}>{item.remark || item.remarks || 'No remark added'}</Text></View><Text style={styles.amount}>{money(item.amount ?? item.exp_amt)}</Text></Pressable>) : <Text style={styles.emptyText}>No expense entries for this month.</Text>}</View><View style={styles.panel}><Text style={styles.panelTitle}>Previous months</Text>{historicalMonths.length ? historicalMonths.map((month, index) => <Pressable key={`${month.month || month.label || index}-${index}`} onPress={() => setSelectedMonth(month.month)} style={[styles.listRow, String(selectedMonth) === String(month.month) && styles.expenseMonthSelected]}><View style={styles.rowMain}><Text style={styles.rowTitle}>{month.label || month.month}</Text><Text style={styles.rowDetail}>{month.status || 'Submitted'} - {list(month.items).length} entries</Text></View><Text style={styles.amount}>{money(month.total)}</Text></Pressable>) : <Text style={styles.emptyText}>No previous months available.</Text>}</View></>}
   </> : <View style={styles.emptyPanel}><Text style={styles.emptyText}>No expense history returned.</Text></View>}</StateView></ScrollView></ModuleShell>;
}

export function LegacyReportsScreen() {
  const [date, setDate] = useState(new Date()); const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [daily, setDaily] = useState(null);
  const load = useCallback(async (target = date) => { setLoading(true); setError(''); try { setData(await authService.getMonthlyReport(monthKey(target))); } catch (e) { setError(e.message || 'Unable to load reports.'); } finally { setLoading(false); } }, [date]);
  useEffect(() => { const request = setTimeout(() => load(), 0); return () => clearTimeout(request); }, [load]);
  const days = list(data?.days); const pob = days.reduce((sum, day) => sum + number(day.pob), 0); const sob = days.reduce((sum, day) => sum + number(day.sob), 0);
  const openDay = async (day) => { try { setDaily(await authService.getDailyReport(day.date)); } catch (e) { setError(e.message || 'Unable to load daily report.'); } };
  return <ModuleShell title="Monthly Reports" subtitle="Review daily activity and POB/SOB performance."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}><MonthBar date={date} onMove={(amount) => setDate((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1))} status={data?.label} /><StateView loading={loading && !data} error={error} onRetry={() => load()}>{data ? <><View style={styles.summaryRow}><SummaryCard label="POB total" value={money(pob)} detail="Monthly total" /><SummaryCard label="SOB total" value={money(sob)} detail="Monthly total" tone="green" /><SummaryCard label="Active days" value={days.length} detail="Reported days" tone="purple" /></View><View style={styles.panel}><Text style={styles.panelTitle}>Daily report</Text>{days.length ? days.map((day, index) => <Pressable key={`${day.date}-${index}`} onPress={() => openDay(day)} style={styles.listRow}><View style={styles.dayBadge}><Text style={styles.dayNumber}>{day.day || index + 1}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{day.summary || day.kind || 'Daily activity'}</Text><Text style={styles.rowDetail}>{day.date}{day.route_id ? ` · Route ${day.route_id}` : ''}</Text></View><View style={styles.amountStack}><Text style={styles.amount}>{money(number(day.pob) + number(day.sob))}</Text><Text style={styles.rowDetail}>Details ›</Text></View></Pressable>) : <Text style={styles.emptyText}>No daily report entries for this month.</Text>}</View>{daily ? <View style={styles.panel}><View style={styles.panelHeader}><Text style={styles.panelTitle}>Daily details · {daily.date}</Text><Pressable onPress={() => setDaily(null)}><Text style={styles.closeText}>Close</Text></Pressable></View>{list(daily.details).map((detail, index) => <View key={`${detail.customer}-${index}`} style={styles.listRow}><View style={styles.rowMain}><Text style={styles.rowTitle}>{detail.customer}</Text><Text style={styles.rowDetail}>{detail.route_id ? `Route ${detail.route_id}` : 'Unlisted customer'}</Text></View><Text style={styles.amount}>{money(detail.pob)}</Text></View>)}</View> : null}</> : null}</StateView></ScrollView></ModuleShell>;
}

function reportRouteName(day) {
  return day?.route_name || day?.routeName || day?.town || day?.route || day?.summary || 'Route activity';
}

function reportRouteId(day) {
  return day?.route_id || day?.routeId || day?.route_no || day?.routeNo || null;
}

function reportAmount(day) {
  return number(day?.amount ?? day?.total ?? (number(day?.pob) + number(day?.sob)));
}

function reportDayStatus(day, isSunday = false) {
  const values = [day?.status, day?.kind, day?.day_type, day?.dayType, day?.activity_type].map((value) => String(value || '').toLowerCase());
  if (day?.holiday || day?.is_holiday || values.some((value) => value.includes('holiday'))) return 'holiday';
  if (day?.leave || day?.is_leave || day?.on_leave || values.some((value) => value.includes('leave'))) return 'leave';
  if (isSunday) return 'sunday';
  return 'normal';
}

function ReportCalendar({ compact, date, days, selectedDate, onSelectDate }) {
  const entries = new Map(days.map((day) => [orderDateKey(day.date), day]));
  return <View style={[styles.tourCalendar, styles.reportCalendarPanel, compact && styles.tourCalendarCompact]}>
    <View style={styles.weekRow}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, index) => <Text key={`${label}-${index}`} style={styles.weekLabel}>{label}</Text>)}</View>
    <View style={styles.reportCalendarGrid}>{calendarCells(date).map((day, index) => {
      const key = day ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}` : `empty-${index}`;
      const entry = entries.get(key);
      const isSunday = day ? new Date(date.getFullYear(), date.getMonth(), day).getDay() === 0 : false;
      const dayStatus = entry ? reportDayStatus(entry, isSunday) : isSunday ? 'sunday' : 'normal';
      if (!day) return <View key={key} style={[styles.tourCalendarBlank, compact && styles.tourCalendarBlankCompact]} />;
      return <Pressable accessibilityRole="button" accessibilityLabel={`Report date ${day}`} key={key} disabled={!entry} onPress={() => entry && onSelectDate(key)} style={[styles.tourCalendarCell, compact && styles.tourCalendarCellCompact, entry && styles.reportCalendarDayEnabled, dayStatus === 'holiday' && styles.reportCalendarHoliday, dayStatus === 'leave' && styles.reportCalendarLeave, dayStatus === 'sunday' && styles.reportCalendarSunday, dayStatus === 'normal' && styles.reportCalendarNormal, selectedDate === key && styles.reportCalendarDaySelected]}>
        <Text style={[styles.tourCalendarDay, styles.reportCalendarDayNumber, (dayStatus === 'holiday' || dayStatus === 'leave') && styles.reportCalendarStatusText, dayStatus === 'sunday' && styles.reportCalendarSundayText, selectedDate === key && styles.reportCalendarDayTextSelected]}>{String(day).padStart(2, '0')}</Text>{compact || !entry ? null : <View style={styles.reportCalendarCopy}>{dayStatus === 'holiday' || dayStatus === 'leave' ? <Text style={[styles.reportCalendarStatus, dayStatus === 'holiday' ? styles.reportCalendarHolidayText : styles.reportCalendarLeaveText]}>{dayStatus === 'holiday' ? 'Holiday' : 'Leave'}</Text> : <><Text style={[styles.reportCalendarRoute, selectedDate === key && styles.reportCalendarDayTextSelected]} numberOfLines={2}>{reportRouteName(entry)}</Text><Text style={[styles.reportCalendarRouteNo, selectedDate === key && styles.reportCalendarDayTextSelected]} numberOfLines={1}>{reportRouteId(entry) ? `Route ${reportRouteId(entry)}` : 'Route'}</Text><Text style={[styles.reportCalendarAmount, selectedDate === key && styles.reportCalendarDayTextSelected]} numberOfLines={1}>{money(reportAmount(entry))}</Text></>}</View>}
      </Pressable>;
    })}</View>
  </View>;
}

export function ReportsScreen() {
  const { isPhone, isLandscape } = useResponsiveLayout();
  const compactCalendar = isPhone && !isLandscape;
  const [date, setDate] = useState(new Date());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedDate, setSelectedDate] = useState(null);
  const [calendarOpen, setCalendarOpen] = useState(true);
  const [daily, setDaily] = useState(null);
  const [dailyLoading, setDailyLoading] = useState(false);

  const load = useCallback(async (target = date) => {
    setLoading(true);
    setError('');
    setSelectedDate(null);
    setCalendarOpen(true);
    setDaily(null);
    try {
      setData(await authService.getMonthlyReport(monthKey(target)));
    } catch (requestError) {
      setError(requestError.message || 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    const request = setTimeout(() => load(), 0);
    return () => clearTimeout(request);
  }, [load]);

  const days = list(data?.days);
  const pob = days.reduce((sum, day) => sum + number(day.pob), 0);
  const sob = days.reduce((sum, day) => sum + number(day.sob), 0);
  const selectedDay = days.find((day) => orderDateKey(day.date) === selectedDate);
  const openDay = async (dayKey) => {
    setSelectedDate(dayKey);
    setCalendarOpen(false);
    setDaily(null);
    setDailyLoading(true);
    setError('');
    try {
      const response = await authService.getDailyReport(dayKey);
      setDaily(response);
    } catch (requestError) {
      setError(requestError.message || 'Unable to load daily report.');
    } finally {
      setDailyLoading(false);
    }
  };
  const showCalendar = () => {
    setCalendarOpen(true);
    setSelectedDate(null);
    setDaily(null);
    setDailyLoading(false);
  };
  const dailyRows = list(daily?.details || daily?.orders || daily?.data?.details || daily?.data?.orders);

  return <ModuleShell title="Monthly Reports" subtitle="Review daily activity and POB/SOB performance."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}><MonthBar date={date} onMove={(amount) => setDate((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1))} status={data?.label} /><StateView loading={loading && !data} error={error} onRetry={() => load()}>{data ? <>
    <View style={styles.summaryRow}><SummaryCard label="POB total" value={money(pob)} detail="Monthly total" /><SummaryCard label="SOB total" value={money(sob)} detail="Monthly total" tone="green" /><SummaryCard label="Active days" value={days.length} detail="Reported days" tone="purple" /></View>
    {calendarOpen ? <ReportCalendar compact={compactCalendar} date={date} days={days} selectedDate={selectedDate} onSelectDate={openDay} /> : <View style={styles.reportCalendarCollapsed}><View><Text style={styles.calendarCollapsedText}>{selectedDate ? displayOrderDate(selectedDate) : formatCalendarMonth(date)}</Text><Text style={styles.panelHint}>{selectedDay ? reportRouteName(selectedDay) : 'Daily report'}</Text></View><Pressable accessibilityLabel="Show report calendar" onPress={showCalendar} style={styles.calendarIconButton}><Text style={styles.calendarIconText}>{'\u25A6'}</Text></Pressable></View>}
    {selectedDate ? <View style={styles.reportDayPanel}><View style={styles.panelHeader}><View style={styles.rowMain}><Text style={styles.panelTitle}>{displayOrderDate(selectedDate)}</Text><Text style={styles.panelHint}>{selectedDay ? `${reportRouteName(selectedDay)}${reportRouteId(selectedDay) ? ` - Route ${reportRouteId(selectedDay)}` : ''}` : 'Daily route orders'}</Text></View><Text style={styles.amount}>{money(reportAmount(selectedDay))}</Text></View>{dailyLoading ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading daily orders...</Text></View> : dailyRows.length ? dailyRows.map((detail, index) => <View key={`${detail.customer || detail.customer_name || index}-${index}`} style={styles.listRow}><View style={styles.dayBadge}><Text style={styles.dayNumber}>{index + 1}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{detail.customer || detail.customer_name || detail.route_name || 'Order'}</Text><Text style={styles.rowDetail}>{detail.route_name || detail.route || (detail.route_id ? `Route ${detail.route_id}` : 'Route order')}{detail.order_id ? ` - Order ${detail.order_id}` : ''}</Text></View><Text style={styles.amount}>{money(detail.amount ?? detail.pob ?? detail.total)}</Text></View>) : <Text style={styles.emptyText}>No order details returned for this day.</Text>}</View> : <Text style={styles.calendarHint}>Select a highlighted day to view its route orders.</Text>}
  </> : null}</StateView></ScrollView></ModuleShell>;
}

export function LegacyLeaveScreen() {
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const load = async () => { setLoading(true); setError(''); try { const [leaveData, options] = await Promise.all([authService.getLeaves(), authService.getLeaveOptions()]); setData({ ...(leaveData || {}), ...(options || {}) }); } catch (e) { setError(e.message || 'Unable to load leave data.'); } finally { setLoading(false); } };
  useEffect(() => { const request = setTimeout(load, 0); return () => clearTimeout(request); }, []);
  return <ModuleShell title="Leave" subtitle="Review leave balances and requests."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><StateView loading={loading && !data} error={error} onRetry={load}>{data ? <><View style={styles.summaryRow}>{list(data.balances || data.leave_balances).slice(0, 3).map((balance, index) => <SummaryCard key={`${balance.code}-${index}`} label={balance.label || balance.code} value={number(balance.available ?? balance.balance)} detail={`${number(balance.unapproved)} pending`} tone={index === 1 ? 'green' : index === 2 ? 'purple' : 'blue'} />)}</View><View style={styles.panel}><View style={styles.panelHeader}><Text style={styles.panelTitle}>Leave requests</Text><Text style={styles.panelHint}>{list(data.requests || data.leaves).length} total</Text></View>{list(data.requests || data.leaves).map((request, index) => <View key={`${request.id || index}-${index}`} style={styles.listRow}><View style={styles.iconCircle}><Text style={styles.iconText}>L</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{request.code || 'Leave request'}</Text><Text style={styles.rowDetail}>{request.from || request.from_date} → {request.to || request.to_date} · {request.days || request.total_days || 0} days</Text></View><Text style={styles.rowStatus}>{request.status || 'In Process'}</Text></View>)}{!list(data.requests || data.leaves).length ? <Text style={styles.emptyText}>No leave requests found.</Text> : null}</View></> : null}</StateView></ScrollView></ModuleShell>;
}

function leaveStatusColor(status) {
  const value = String(status || '').toLowerCase();
  if (value.includes('reject')) return '#C62828';
  if (value.includes('approv')) return '#178A66';
  return '#B86600';
}

function leaveBalanceTone(code, index) {
  const value = String(code || '').toUpperCase();
  if (value === 'PL') return 'purple';
  if (value === 'OL') return 'green';
  return index === 1 ? 'green' : index === 2 ? 'purple' : 'blue';
}

function LeaveCalendar({ compact, month, requests, events, onDayPress }) {
  const requestFor = (key) => requests.find((item) => { const from = orderDateKey(item.from || item.from_date); const to = orderDateKey(item.to || item.to_date); return from && to && key >= from && key <= to; });
  const eventFor = (key) => events.filter((item) => orderDateKey(item.date || item.day) === key);
  return <View style={[styles.tourCalendar, compact && styles.tourCalendarCompact]}>
    <View style={styles.monthSelector}><Pressable accessibilityLabel="Previous leave month" onPress={() => onDayPress(null, -1)} style={styles.monthArrow}><Text style={styles.monthArrowText}>{'\u2039'}</Text></Pressable><Text style={styles.monthSelectorTitle}>{formatCalendarMonth(month)}</Text><Pressable accessibilityLabel="Next leave month" onPress={() => onDayPress(null, 1)} style={styles.monthArrow}><Text style={styles.monthArrowText}>{'\u203A'}</Text></Pressable></View>
    <View style={styles.weekRow}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, index) => <Text key={`${label}-${index}`} style={styles.weekLabel}>{label}</Text>)}</View>
    <View style={styles.tourCalendarGrid}>{calendarCells(month).map((day, index) => {
      if (!day) return <View key={`empty-${index}`} style={[styles.tourCalendarBlank, compact && styles.tourCalendarBlankCompact]} />;
      const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const request = requestFor(key);
      const dayEvents = eventFor(key);
      const optionalHoliday = dayEvents.find((event) => String(event.type || '').toLowerCase() === 'optional_holiday');
      const event = dayEvents.find((item) => item !== optionalHoliday);
      const isToday = key === dateString(new Date());
      const isSunday = new Date(month.getFullYear(), month.getMonth(), day).getDay() === 0;
      const cellTone = request ? { backgroundColor: `${leaveStatusColor(request.status)}22`, borderColor: leaveStatusColor(request.status) } : optionalHoliday ? styles.tourCalendarCellHoliday : isSunday ? styles.tourCalendarCellSunday : null;
      return <Pressable accessibilityRole="button" accessibilityLabel={`Leave date ${day}`} key={key} onPress={() => onDayPress(new Date(month.getFullYear(), month.getMonth(), day))} style={[styles.tourCalendarCell, compact && styles.tourCalendarCellCompact, cellTone, isToday && styles.tourCalendarToday]}>
        <Text style={styles.tourCalendarDay}>{String(day).padStart(2, '0')}</Text>
        {compact ? null : <View style={[styles.tourCalendarContent, request ? { backgroundColor: `${leaveStatusColor(request.status)}22` } : optionalHoliday ? styles.tourCalendarHoliday : isSunday ? styles.tourCalendarSunday : null]}>
          {request ? <><Text style={[styles.tourCalendarLabel, { color: leaveStatusColor(request.status) }]} numberOfLines={1}>{request.code || 'Leave'}</Text><Text style={[styles.tourCalendarMeta, { color: leaveStatusColor(request.status) }]} numberOfLines={1}>{request.status || 'In Process'}</Text></> : optionalHoliday ? <Text style={styles.tourCalendarHolidayText} numberOfLines={2}>{optionalHoliday.title || 'Optional holiday'}</Text> : event ? <Text style={styles.tourCalendarMeta} numberOfLines={2}>{event.title || event.type || 'Event'}</Text> : <Text style={styles.tourCalendarOpen}>+ Apply</Text>}
        </View>}
      </Pressable>;
    })}</View>
    {compact ? null : <View style={styles.tourLegend}><Text style={styles.legendItem}>● Leave request</Text><Text style={styles.legendHoliday}>● Optional holiday</Text><Text style={styles.legendSunday}>● Sunday</Text><Text style={styles.legendOpen}>● Open day</Text></View>}
  </View>;
}

function leaveDateOptions() {
  const today = new Date();
  return Array.from({ length: 396 }, (_, index) => { const value = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30 + index); return { id: dateString(value), name: value.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) }; });
}

function LeaveFormModal({ visible, initialDate, balances, requests, codes, events, onClose, onSaved }) {
  const dates = useMemo(() => leaveDateOptions(), []);
  const [code, setCode] = useState(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [starts, setStarts] = useState('Beginning Of The Day');
  const [ends, setEnds] = useState('End Of The Day');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return undefined;
    const request = setTimeout(() => {
      const initial = initialDate
        ? dateString(initialDate)
        : dates.find((item) => item.id === dateString(new Date()))?.id || dates[30]?.id;
      setCode(null);
      setFrom(initial);
      setTo(initial);
      setStarts('Beginning Of The Day');
      setEnds('End Of The Day');
      setReason('');
      setError('');
    }, 0);
    return () => clearTimeout(request);
  }, [dates, initialDate, visible]);

  const normalizedCode = String(code || '').toUpperCase();
  const isPlannedLeave = normalizedCode === 'PL';
  const effectiveStarts = isPlannedLeave ? 'Beginning Of The Day' : starts;
  const effectiveEnds = isPlannedLeave ? 'End Of The Day' : ends;
  const selectedBalance = balances.find((item) => String(item.code || item.leave_code).toUpperCase() === normalizedCode);
  const dayCount = () => {
    if (!from || !to || to < from) return 0;
    const start = new Date(`${from}T00:00:00`);
    const finish = new Date(`${to}T00:00:00`);
    const inclusiveDays = Math.floor((finish - start) / 86400000) + 1;
    return inclusiveDays - (effectiveStarts === 'Second Half' ? 0.5 : 0) - (effectiveEnds === 'First Half' ? 0.5 : 0);
  };
  const hasOptionalHoliday = list(events).some((event) => orderDateKey(event.date || event.day) === from && String(event.type || '').toLowerCase() === 'optional_holiday');

  const save = async () => {
    const days = dayCount();
    const overlap = requests.some((item) => String(item.status || '').toLowerCase() !== 'rejected'
      && from <= orderDateKey(item.to || item.to_date)
      && to >= orderDateKey(item.from || item.from_date));
    if (!normalizedCode) return setError('Please select a leave type.');
    if (!from || !to || to < from || days <= 0) return setError('Select a valid leave period.');
    if (effectiveStarts === 'Second Half' && effectiveEnds === 'First Half') return setError('Leave starting in the middle of the day must end at the end of the day.');
    if (!reason.trim()) return setError('Please enter a reason.');
    if (reason.trim().length > 100) return setError('Reason must be 100 characters or less.');
    if (overlap) return setError('Leave already exists for the selected period.');
    if (normalizedCode !== 'LWP' && (!selectedBalance || days > Number(selectedBalance.available ?? selectedBalance.balance ?? 0) - Number(selectedBalance.unapproved || 0))) return setError('Insufficient leave balance.');
    if (normalizedCode === 'PL' && days < 3) return setError('Planned leave must be at least 3 days.');
    if (normalizedCode === 'CL' && days > 2) return setError('Casual leave cannot be more than two days.');
    if (normalizedCode === 'OL' && (days !== 1 || from !== to)) return setError('Optional leave must be one day.');
    if (normalizedCode === 'OL' && !hasOptionalHoliday) return setError('Optional leave is not applicable on this date.');
    if (normalizedCode === 'OL') {
      const selected = new Date(`${from}T00:00:00`);
      const today = new Date();
      const noticeDays = Math.floor((selected - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
      if (noticeDays <= 5) return setError('Optional leave must be informed at least 6 days in advance.');
    }
    setSaving(true);
    setError('');
    try {
      await authService.saveLeave({
        leave_code: normalizedCode,
        from_date: from,
        to_date: to,
        leave_starts: effectiveStarts === 'Beginning Of The Day' ? 'B' : 'M',
        leave_ends: effectiveEnds === 'End Of The Day' ? 'E' : 'M',
        days,
        reason: reason.trim(),
      });
      onSaved();
    } catch (requestError) {
      setError(requestError.message || 'Unable to submit leave.');
    } finally {
      setSaving(false);
    }
  };

  const codeOptions = codes.map((item) => ({
    id: item.code || item.leave_code,
    name: `${item.code || item.leave_code} - ${item.label || item.name || item.description || ''}`,
  }));
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <View style={styles.formSurface}>
      <View style={styles.formHeader}><View><Text style={styles.formTitle}>Apply for Leave</Text><Text style={styles.formSubtitle}>Manage your leave and submit it for approval</Text></View><Pressable accessibilityLabel="Close leave form" onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>{'\u00D7'}</Text></Pressable></View>
      <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
        <View style={styles.formCard}>
          <Text style={styles.formSectionTitle}>Leave details</Text>
          <ChoiceList label="Leave type" value={code} placeholder="Select leave type" options={codeOptions} onSelect={setCode} disabled={saving} />
          {selectedBalance ? <View style={styles.leaveBalanceRow}><Text style={styles.leaveBalanceText}>Available: {number(selectedBalance.available ?? selectedBalance.balance)} | Pending: {number(selectedBalance.unapproved)}</Text></View> : null}
          <ChoiceList label="From date" value={from} placeholder="Select start date" options={dates} onSelect={(value) => { setFrom(value); if (to && to < value) setTo(value); }} disabled={saving} />
          <ChoiceList label="To date" value={to} placeholder="Select end date" options={dates.filter((item) => !from || item.id >= from)} onSelect={setTo} disabled={saving} />
          <View style={styles.leaveHalfRow}><View style={styles.leaveHalfColumn}><Text style={styles.formLabel}>Leave starts</Text><ChoiceList value={effectiveStarts} placeholder="Start" options={['Beginning Of The Day', 'Second Half'].map((item) => ({ id: item, name: item }))} onSelect={setStarts} disabled={saving || isPlannedLeave} /></View><View style={styles.leaveHalfColumn}><Text style={styles.formLabel}>Leave ends</Text><ChoiceList value={effectiveEnds} placeholder="End" options={['End Of The Day', 'First Half'].map((item) => ({ id: item, name: item }))} onSelect={setEnds} disabled={saving || isPlannedLeave} /></View></View>
          <Text style={styles.formLabel}>Number of days</Text><TextInput editable={false} value={String(dayCount())} style={[styles.expenseInput, styles.readOnlyInput]} />
          <Text style={styles.formLabel}>Reason / remarks</Text><TextInput value={reason} onChangeText={setReason} maxLength={100} multiline numberOfLines={4} placeholder="Enter reason" placeholderTextColor={colors.muted} style={[styles.expenseInput, styles.expenseRemark]} />
          {error ? <Text style={styles.formError}>{error}</Text> : null}
          <Pressable disabled={saving} onPress={save} style={[styles.saveButton, saving && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Submitting...' : 'Submit for approval'}</Text></Pressable>
        </View>
      </ScrollView>
    </View>
  </Modal>;
}

export function LeaveScreen() {
  const { nonReportingDate } = useAppContext();
  const { isPhone, isLandscape } = useResponsiveLayout();
  const compactCalendar = isPhone && !isLandscape;
  const [month, setMonth] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); const [data, setData] = useState(null); const [options, setOptions] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [formVisible, setFormVisible] = useState(false); const [initialDate, setInitialDate] = useState(null); const [activeTab, setActiveTab] = useState('calendar');
  const load = useCallback(async (target = month) => { setLoading(true); setError(''); try { const [leaveData, leaveOptions] = await Promise.all([authService.getLeaves(monthKey(target)), authService.getLeaveOptions()]); setData(leaveData || {}); setOptions(leaveOptions || {}); } catch (requestError) { setError(requestError.message || 'Unable to load leave information.'); } finally { setLoading(false); } }, [month]);
  useEffect(() => { const request = setTimeout(() => load(), 0); return () => clearTimeout(request); }, [load]);
  const balances = list(data?.balances || data?.leave_balances); const requests = list(data?.requests || data?.leaves); const events = list(data?.calendar || data?.events); const codes = list(options?.codes || options?.leave_codes);
  const leaveTabs = <View style={styles.leaveTabBar} accessibilityRole="tablist"><Pressable accessibilityRole="tab" accessibilityState={{ selected: activeTab === 'calendar' }} onPress={() => setActiveTab('calendar')} style={[styles.leaveTab, activeTab === 'calendar' && styles.leaveTabActive]}><Text style={[styles.leaveTabText, activeTab === 'calendar' && styles.leaveTabTextActive]}>Calendar</Text></Pressable><Pressable accessibilityRole="tab" accessibilityState={{ selected: activeTab === 'list' }} onPress={() => setActiveTab('list')} style={[styles.leaveTab, activeTab === 'list' && styles.leaveTabActive]}><Text style={[styles.leaveTabText, activeTab === 'list' && styles.leaveTabTextActive]}>Leave list</Text></Pressable></View>;
  const leaveList = <View style={styles.panel}><View style={styles.panelHeader}><Text style={styles.panelTitle}>Leave requests</Text><Text style={styles.panelHint}>{requests.length} total</Text></View>{requests.length ? requests.map((request, index) => <View key={`${request.id || index}-${index}`} style={styles.listRow}><View style={[styles.iconCircle, { backgroundColor: `${leaveStatusColor(request.status)}22` }]}><Text style={[styles.iconText, { color: leaveStatusColor(request.status) }]}>{request.code || 'L'}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{displayOrderDate(request.from || request.from_date)} - {displayOrderDate(request.to || request.to_date)}</Text><Text style={styles.rowDetail}>{request.reason || request.remarks || 'No reason provided'} - {number(request.days || request.total_days)} days</Text></View><Text style={[styles.rowStatus, { color: leaveStatusColor(request.status) }]}>{request.status || 'In Process'}</Text></View>) : <Text style={styles.emptyText}>No leave requests found.</Text>}</View>;
  return <ModuleShell title="Leave" subtitle="Review balances, calendar events, and leave requests."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}><StateView loading={loading && !data} error={error} onRetry={() => load()}>{data ? <><View style={styles.summaryRow}>{balances.slice(0, 3).map((balance, index) => <SummaryCard key={`${balance.code || index}-${index}`} label={balance.label || balance.code || 'Leave'} value={number(balance.available ?? balance.balance)} detail={`${number(balance.unapproved)} pending`} tone={leaveBalanceTone(balance.code, index)} />)}</View><View style={styles.leaveToolbar}><Text style={styles.panelTitle}>Leave activity</Text><Pressable accessibilityRole="button" onPress={() => { setInitialDate(null); setFormVisible(true); }} style={styles.addOrderButton}><Text style={styles.addOrderButtonText}>+ Apply leave</Text></Pressable></View>{leaveTabs}{activeTab === 'calendar' ? <LeaveCalendar compact={compactCalendar} month={month} requests={requests} events={events} onDayPress={(day, delta) => delta ? setMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1)) : (() => { setInitialDate(day); setFormVisible(true); })()} /> : leaveList}</> : null}</StateView></ScrollView><LeaveFormModal visible={formVisible} initialDate={initialDate || reportingDate(nonReportingDate)} balances={balances} requests={requests} codes={codes} events={events} onClose={() => setFormVisible(false)} onSaved={() => { setFormVisible(false); load(); }} /></ModuleShell>;
}

export function LegacyAspCampaignScreen() {
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const load = async () => { setLoading(true); setError(''); try { const [orders, options] = await Promise.all([authService.getAspCampaignOrders(), authService.getAspCampaignOptions()]); setData({ ...(orders || {}), options: options || {} }); } catch (e) { setError(e.message || 'Unable to load ASP Sanjevani.'); } finally { setLoading(false); } };
  useEffect(() => { const request = setTimeout(load, 0); return () => clearTimeout(request); }, []);
  const orders = list(data?.orders); const total = orders.reduce((sum, order) => sum + number(order.amount), 0);
  return <ModuleShell title="ASP Sanjevani" subtitle="Review campaign orders and product activity."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><StateView loading={loading && !data} error={error} onRetry={load}>{data ? <><View style={styles.summaryRow}><SummaryCard label="Orders" value={orders.length} detail="Campaign orders" /><SummaryCard label="Value" value={money(total)} detail="Total campaign value" tone="green" /><SummaryCard label="Products" value={list(data.options?.products).length} detail="Available products" tone="purple" /></View><View style={styles.panel}><Text style={styles.panelTitle}>Campaign orders</Text>{orders.length ? orders.map((order, index) => <View key={`${order.order_id || index}-${index}`} style={styles.listRow}><View style={styles.iconCircle}><Text style={styles.iconText}>A</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{order.customer || 'Customer'}</Text><Text style={styles.rowDetail}>{order.date} · {order.order_to || 'Order'} · {order.status || 'Draft'}</Text></View><Text style={styles.amount}>{money(order.amount)}</Text></View>) : <Text style={styles.emptyText}>No ASP campaign orders found.</Text>}</View></> : null}</StateView></ScrollView></ModuleShell>;
}

/* eslint-disable no-unused-vars, react-hooks/set-state-in-effect */
function LegacyCampaignForm({ variant = 'asp', visible, options, onClose, onSaved }) {
  const isOvd = variant === 'ovd';
  const [customerId, setCustomerId] = useState(null);
  const [orderToId, setOrderToId] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [saving, setSaving] = useState(false);
  const [invoice, setInvoice] = useState(null);
  const [error, setError] = useState('');
  const products = list(options?.products);

  useEffect(() => {
    if (!visible) return;
    const request = setTimeout(() => { setCustomerId(null); setOrderToId(null); setQuantities({}); setInvoice(null); setError(''); }, 0);
    return () => clearTimeout(request);
  }, [visible]);

  const save = async () => {
    if (customerId == null || orderToId == null) { setError('Select Customer Name and Order To.'); return; }
    const items = [];
    for (const product of products) {
      const quantity = Number(quantities[product.product_id || product.id] || 0);
      if (!Number.isFinite(quantity) || quantity < 0 || (!isOvd && quantity > 0 && !ASP_QUANTITIES.includes(quantity))) { setError(`${product.name || product.product_name}: quantity must be ${isOvd ? 'greater than zero.' : '50, 75, or 100.'}`); return; }
      const freeQuantity = Number(quantities[`${product.product_id || product.id}_free`] || 0);
      if (quantity > 0) items.push({ product_id: product.product_id || product.id, quantity, free_quantity: isOvd ? freeQuantity : 0 });
    }
    if (!items.length) { setError('Enter quantity for at least one product.'); return; }
    setSaving(true);
    setError('');
    try {
      const saved = await (isOvd ? authService.saveOvdCampaignOrder : authService.saveAspCampaignOrder)({ customer_id: customerId, order_to_id: orderToId, items });
      if (invoice && saved?.order_id) await (isOvd ? authService.uploadOvdCampaignInvoice : authService.uploadAspCampaignInvoice)(saved.order_id, invoice);
      onSaved();
    } catch (requestError) {
      setError(requestError.message || 'Unable to save ASP campaign order.');
    } finally {
      setSaving(false);
    }
  };

  const lineValues = (product) => {
    const id = product.product_id || product.id;
    const quantity = Number(quantities[id] || 0);
    const freeQuantity = isOvd ? Number(quantities[`${id}_free`] || 0) : quantity > 0 ? (quantity / 50) * 10 : 0;
    const amount = quantity * Number(product.rate || product.price || 0);
    return { quantity, freeQuantity, amount };
  };

  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><View style={styles.formSurface}><View style={styles.formHeader}><View><Text style={styles.formTitle}>Add {isOvd ? '1226 OVD' : 'ASP Sanjeevani'}</Text><Text style={styles.formSubtitle}>Create campaign order</Text></View><Pressable accessibilityLabel="Close campaign form" onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>{'\u00D7'}</Text></Pressable></View><ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled"><View style={styles.formCard}><Text style={styles.formSectionTitle}>Order setup</Text><ChoiceList label="Customer Name" value={customerId} placeholder="Select customer" options={list(options?.customers)} onSelect={(value) => { setCustomerId(value); setOrderToId(null); }} disabled={saving} /><ChoiceList label="Order To" value={orderToId} placeholder="Select order-to party" options={list(options?.order_to_options || options?.orderTo)} onSelect={setOrderToId} disabled={saving || customerId == null} /></View><Text style={styles.formSectionTitle}>{isOvd ? 'OVD products' : 'ASP products'}</Text>{products.length ? products.map((product) => { const id = product.product_id || product.id; const values = lineValues(product); return <View key={id} style={styles.formProduct}><View style={styles.formProductCopy}><Text style={styles.formProductName}>{product.name || product.product_name || 'Product'}</Text><Text style={styles.formProductRate}>Rate {money(product.rate || product.price)}</Text><Text style={styles.formProductCalculated}>Free {values.freeQuantity}  ·  Amount {money(values.amount)}</Text></View><TextInput accessibilityLabel={`${product.name || 'Product'} quantity`} placeholder={isOvd ? 'Qty' : 'Qty (50+)'} placeholderTextColor={colors.muted} keyboardType="number-pad" value={String(quantities[id] || '')} onChangeText={(value) => setQuantities((current) => ({ ...current, [id]: value.replace(/\D/g, '') }))} style={styles.quantityInput} />{isOvd ? <TextInput accessibilityLabel={`${product.name || 'Product'} free quantity`} placeholder="Free" placeholderTextColor={colors.muted} keyboardType="number-pad" value={String(quantities[`${id}_free`] || '')} onChangeText={(value) => setQuantities((current) => ({ ...current, [`${id}_free`]: value.replace(/\D/g, '') }))} style={styles.quantityInput} /> : null}</View>; }) : <View style={styles.emptyPanel}><Text style={styles.emptyText}>No {isOvd ? 'OVD' : 'ASP'} products are available.</Text></View>}{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving} onPress={save} style={[styles.saveButton, saving && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Saving...' : 'Save campaign order'}</Text></Pressable><Text style={styles.formHint}>ASP free quantity is calculated as 10 for every 50 ordered. Invoice upload is available after saving.</Text></ScrollView></View></Modal>;
}

/* eslint-disable no-unused-vars */
function LegacyCampaignScreenUnused({ variant = 'asp' }) {
  const { employeeContext } = useAuth();
  const [resolvedVariant, setResolvedVariant] = useState(variant);
  const isOvd = resolvedVariant === 'ovd';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formVisible, setFormVisible] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const load = useCallback(async () => { setLoading(true); setError(''); try { const [orders, options] = await Promise.all([(isOvd ? authService.getOvdCampaignOrders : authService.getAspCampaignOrders)(), (isOvd ? authService.getOvdCampaignOptions : authService.getAspCampaignOptions)()]); setData({ ...(orders || {}), options: options || {} }); } catch (requestError) { setError(requestError.message || `Unable to load ${isOvd ? 'OVD' : 'ASP'} campaign orders.`); } finally { setLoading(false); } }, [isOvd]);
  useEffect(() => {
    let active = true;
    authService.getCampaignAccess().then((access) => {
      if (active && (access?.variant === 'asp' || access?.variant === 'ovd')) setResolvedVariant(access.variant);
    }).catch(() => {
      // Keep the employee-context fallback while the access endpoint is unavailable.
      if (active) setResolvedVariant(Array.isArray(employeeContext?.divisions) && employeeContext.divisions.some((division) => Number(division) === 11) ? 'ovd' : variant);
    });
    return () => { active = false; };
  }, [employeeContext, variant]);
  useEffect(() => {
    if (!selectedOrder?.order_id || selectedOrder.items) return undefined;
    let active = true;
    setDetailLoading(true);
    (isOvd ? authService.getOvdCampaignOrder : authService.getAspCampaignOrder)(selectedOrder.order_id)
      .then((detail) => { if (active && detail) setSelectedOrder(detail); })
      .catch(() => {})
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [isOvd, selectedOrder?.order_id, selectedOrder?.items]);
  useEffect(() => { const request = setTimeout(load, 0); return () => clearTimeout(request); }, [load]);
  const orders = list(data?.orders);
  const total = orders.reduce((sum, order) => sum + number(order.amount), 0);
  const openLink = async (url, label) => { if (!url) { Alert.alert(label, `${label} is not available for this order.`); return; } try { await Linking.openURL(url); } catch { Alert.alert(label, `Unable to open ${label.toLowerCase()}.`); } };
  const reportUrl = (order) => order?.report_url || order?.reportUrl || order?.downloads?.report || order?.exports?.report || null;
  const invoiceUrls = (order) => list(order?.invoice_urls || order?.invoiceUrls || order?.documents).map((item) => typeof item === 'string' ? item : item.url || item.download_url).filter(Boolean);
  const openOrder = async (order) => {
    setSelectedOrder(order);
    if (!order?.order_id) return;
    setDetailLoading(true);
    try {
      const detail = await (isOvd ? authService.getOvdCampaignOrder : authService.getAspCampaignOrder)(order.order_id);
      if (detail) setSelectedOrder(detail);
    } catch (requestError) {
      Alert.alert('Order details', requestError.message || 'Unable to load order details.');
    } finally {
      setDetailLoading(false);
    }
  };
  return <ModuleShell title={isOvd ? '1226 OVD' : 'ASP Sanjeevani'} subtitle="Review campaign orders and product activity."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><StateView loading={loading && !data} error={error} onRetry={load}>{data ? <><View style={styles.summaryRow}><SummaryCard label="Orders" value={orders.length} detail="Campaign orders" /><SummaryCard label="Value" value={money(total)} detail="Total campaign value" tone="green" /><SummaryCard label="Products" value={list(data.options?.products).length} detail="Available products" tone="purple" /></View><View style={styles.campaignToolbar}><Text style={styles.panelTitle}>Campaign orders</Text><Pressable accessibilityRole="button" onPress={() => setFormVisible(true)} style={styles.addOrderButton}><Text style={styles.addOrderButtonText}>+ Add campaign</Text></Pressable></View>{orders.length ? orders.map((order, index) => <View key={`${order.order_id || order.id || index}-${index}`} style={styles.campaignOrderCard}><View style={styles.campaignOrderHeader}><View style={styles.iconCircle}><Text style={styles.iconText}>{isOvd ? 'O' : 'A'}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{order.customer || order.customer_name || 'Customer'}</Text><Text style={styles.rowDetail}>{order.date || order.order_date || 'Date unavailable'} - {order.order_to || order.orderTo || 'Order'}</Text></View><Text style={styles.amount}>{money(order.amount || order.total)}</Text></View><View style={styles.campaignActions}><Pressable onPress={() => setSelectedOrder(order)} style={styles.campaignAction}><Text style={styles.campaignActionText}>View order</Text></Pressable><Pressable disabled={!reportUrl(order)} onPress={() => openLink(reportUrl(order), 'Report')} style={[styles.campaignAction, !reportUrl(order) && styles.campaignActionDisabled]}><Text style={styles.campaignActionText}>Report</Text></Pressable>{invoiceUrls(order).map((url, invoiceIndex) => <Pressable key={`${url}-${invoiceIndex}`} onPress={() => openLink(url, 'Invoice')} style={styles.campaignAction}><Text style={styles.campaignActionText}>Invoice {invoiceIndex + 1}</Text></Pressable>)}</View></View>) : <View style={styles.emptyPanel}><Text style={styles.emptyText}>No {isOvd ? 'OVD' : 'ASP'} campaign orders found.</Text></View>}</> : null}</StateView></ScrollView><CampaignForm variant={resolvedVariant} visible={formVisible} options={data?.options} onClose={() => setFormVisible(false)} onSaved={() => { setFormVisible(false); load(); }} />{selectedOrder ? <Modal visible animationType="slide" onRequestClose={() => setSelectedOrder(null)}><ScrollView contentContainerStyle={styles.detailModalContent}><View style={styles.detailModalHeader}><Text style={styles.detailTitle}>Campaign order</Text><Pressable onPress={() => setSelectedOrder(null)}><Text style={styles.detailBackText}>Close</Text></Pressable></View><Text style={styles.detailOrderId}>Order #{selectedOrder.order_id || selectedOrder.id || '-'}</Text><Text style={styles.detailMeta}>{selectedOrder.date || selectedOrder.order_date || 'Date unavailable'}</Text><View style={styles.detailFacts}><Text style={styles.factLabel}>Customer</Text><Text style={styles.factValue}>{selectedOrder.customer || selectedOrder.customer_name || 'Customer'}</Text><Text style={styles.factLabel}>Order To</Text><Text style={styles.factValue}>{selectedOrder.order_to || selectedOrder.orderTo || '-'}</Text><Text style={styles.factLabel}>Status</Text><Text style={styles.factValue}>{statusLabel(selectedOrder.status)}</Text></View>{list(selectedOrder.items || selectedOrder.products).map((item, index) => <View key={`${item.product_id || item.id || index}-${index}`} style={styles.listRow}><View style={styles.rowMain}><Text style={styles.rowTitle}>{item.name || item.product || item.product_name || 'Product'}</Text><Text style={styles.rowDetail}>Quantity: {item.quantity || item.qty || 0}</Text></View><Text style={styles.amount}>{money(item.amount || item.total)}</Text></View>)}</ScrollView></Modal> : null}</ModuleShell>;
}

/* eslint-enable no-unused-vars, react-hooks/set-state-in-effect */
function CampaignForm({ variant = 'asp', visible, options, onClose, onSaved }) {
  const isOvd = variant === 'ovd';
  const [customerId, setCustomerId] = useState(null); const [orderToId, setOrderToId] = useState(null); const [quantities, setQuantities] = useState({}); const [invoice, setInvoice] = useState(null); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const products = list(options?.products);
  const lineValues = (product) => { const id = product.product_id || product.id; const quantity = Number(quantities[id] || 0); const freeQuantity = isOvd ? Number(quantities[`${id}_free`] || 0) : quantity > 0 ? (quantity / 50) * 10 : 0; return { quantity, freeQuantity, amount: quantity * Number(product.rate || product.price || 0) }; };
  const save = async () => {
    if (customerId == null || orderToId == null) { setError('Select Customer Name and Order To.'); return; }
    const items = products.map((product) => { const values = lineValues(product); return { product_id: product.product_id || product.id, quantity: values.quantity, free_quantity: isOvd ? values.freeQuantity : 0 }; }).filter((item) => item.quantity > 0);
    if (!items.length) { setError('Enter quantity for at least one product.'); return; }
    if (!isOvd && items.some((item) => !ASP_QUANTITIES.includes(item.quantity))) { setError('ASP quantity must be 50, 75, or 100 only.'); return; }
    setSaving(true); setError('');
    try { const saved = await (isOvd ? authService.saveOvdCampaignOrder : authService.saveAspCampaignOrder)({ customer_id: customerId, order_to_id: orderToId, items }); if (invoice && saved?.order_id) await (isOvd ? authService.uploadOvdCampaignInvoice : authService.uploadAspCampaignInvoice)(saved.order_id, invoice); onSaved(); } catch (requestError) { setError(requestError.message || 'Unable to save campaign order.'); } finally { setSaving(false); }
  };
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><View style={styles.formSurface}><View style={styles.formHeader}><View><Text style={styles.formTitle}>Add {isOvd ? '1226 OVD' : 'ASP Sanjeevani'}</Text><Text style={styles.formSubtitle}>Create campaign order</Text></View><Pressable onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>×</Text></Pressable></View><ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled"><View style={styles.formCard}><Text style={styles.formSectionTitle}>Order setup</Text><ChoiceList label="Customer Name" value={customerId} placeholder="Select customer" options={list(options?.customers)} onSelect={(value) => { setCustomerId(value); setOrderToId(null); }} disabled={saving} /><ChoiceList label="Order To" value={orderToId} placeholder="Select order-to party" options={list(options?.order_to_options || options?.orderTo || options?.order_to)} onSelect={setOrderToId} disabled={saving || customerId == null} /><Text style={styles.formLabel}>Invoice</Text><Pressable disabled={saving} onPress={async () => { try { setInvoice(await pickInvoice()); } catch { setError('Unable to select the invoice.'); } }} style={styles.uploadButton}><Text style={styles.uploadButtonText}>{invoice ? `Selected: ${invoice.name || 'invoice'}` : 'Upload invoice (PDF or image)'}</Text></Pressable></View><Text style={styles.formSectionTitle}>{isOvd ? 'OVD products' : 'ASP products'}</Text>{products.map((product) => { const id = product.product_id || product.id; const values = lineValues(product); return <View key={id} style={styles.formProduct}><View style={styles.formProductCopy}><Text style={styles.formProductName}>{product.name || product.product_name || 'Product'}</Text><Text style={styles.formProductRate}>Rate {money(product.rate || product.price)}</Text><Text style={styles.formProductCalculated}>Free quantity: {values.freeQuantity} · Amount: {money(values.amount)}</Text></View><TextInput placeholder={isOvd ? 'Qty' : 'Qty (50+)'} placeholderTextColor={colors.muted} keyboardType="number-pad" value={String(quantities[id] || '')} onChangeText={(value) => setQuantities((current) => ({ ...current, [id]: value.replace(/\D/g, '') }))} style={styles.quantityInput} />{isOvd ? <TextInput placeholder="Free" placeholderTextColor={colors.muted} keyboardType="number-pad" value={String(quantities[`${id}_free`] || '')} onChangeText={(value) => setQuantities((current) => ({ ...current, [`${id}_free`]: value.replace(/\D/g, '') }))} style={styles.quantityInput} /> : null}</View>; })}{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving} onPress={save} style={[styles.saveButton, saving && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Saving...' : 'Save campaign order'}</Text></Pressable></ScrollView></View></Modal>;
}

/* eslint-disable no-unused-vars */
function LegacyCampaignOrderDrawer({ visible, order, isOvd, loading, onClose, onInvoiceUploaded }) {
  const [uploading, setUploading] = useState(false);
  const upload = async () => { try { const file = await pickInvoice(); if (!file) return; setUploading(true); await (isOvd ? authService.uploadOvdCampaignInvoice : authService.uploadAspCampaignInvoice)(order.order_id, file); Alert.alert('Invoice uploaded', 'The invoice was uploaded successfully.'); onInvoiceUploaded?.(); } catch (requestError) { Alert.alert('Invoice upload', requestError.message || 'Unable to upload the invoice.'); } finally { setUploading(false); } };
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><View style={styles.drawerOverlay}><Pressable style={styles.drawerBackdrop} onPress={onClose} /><View style={styles.drawerCard}><View style={styles.drawerHandle} /><View style={styles.drawerHeader}><View style={styles.drawerHeaderCopy}><Text style={styles.drawerTitle}>Campaign order</Text><Text style={styles.drawerSubtitle}>Order #{order?.order_id || order?.id || '-'}</Text></View><Pressable onPress={onClose} style={styles.drawerClose}><Text style={styles.drawerCloseText}>×</Text></Pressable></View><ScrollView contentContainerStyle={styles.drawerContent}>{loading ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading order details...</Text></View> : <><View style={styles.detailCallout}><Text style={styles.detailCalloutEyebrow}>{isOvd ? '1226 OVD' : 'ASP Sanjeevani'}</Text><Text style={styles.detailCalloutTitle}>{order?.customer || order?.customer_name || 'Customer'}</Text><Text style={styles.detailCalloutMeta}>{order?.date || order?.order_date || 'Date unavailable'} · {money(order?.amount || order?.total)}</Text></View><View style={styles.detailFact}><Text style={styles.detailFactLabel}>Order To</Text><Text style={styles.detailFactValue}>{order?.order_to || order?.orderTo || '-'}</Text><Text style={styles.detailFactLabel}>Status</Text><Text style={styles.detailFactValue}>{statusLabel(order?.status)}</Text></View>{list(order?.items || order?.products).map((item, index) => <View key={`${item.product_id || item.id || index}-${index}`} style={styles.listRow}><View style={styles.rowMain}><Text style={styles.rowTitle}>{item.name || item.product || item.product_name || 'Product'}</Text><Text style={styles.rowDetail}>Quantity: {item.quantity || item.qty || 0}</Text></View><Text style={styles.amount}>{money(item.amount || item.total)}</Text></View>)}<Pressable disabled={uploading} onPress={upload} style={[styles.uploadButton, uploading && styles.saveButtonDisabled]}><Text style={styles.uploadButtonText}>{uploading ? 'Uploading invoice...' : 'Upload invoice'}</Text></Pressable><Pressable onPress={() => downloadCampaignReport(order)} style={styles.reportDownloadButton}><Text style={styles.reportDownloadText}>Download report</Text></Pressable></>}</ScrollView></View></View></Modal>;
}

function CampaignOrderDrawer({ visible, order, isOvd, loading, onClose, onInvoiceUploaded }) {
  const [uploading, setUploading] = useState(false);
  const documents = list(order?.documents || order?.uploaded_documents || order?.uploadedDocuments);
  const upload = async () => { try { const file = await pickInvoice(); if (!file) return; setUploading(true); await (isOvd ? authService.uploadOvdCampaignInvoice : authService.uploadAspCampaignInvoice)(order.order_id, file); Alert.alert('Invoice uploaded', 'The invoice was uploaded successfully.'); onInvoiceUploaded?.(); } catch (requestError) { Alert.alert('Invoice upload', requestError.message || 'Unable to upload the invoice.'); } finally { setUploading(false); } };
  const openDocument = async (document) => { const url = document?.url || document?.download_url; if (!url) return; try { await Linking.openURL(url); } catch { Alert.alert('Document', 'Unable to open this document.'); } };
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><View style={styles.drawerOverlay}><Pressable style={styles.drawerBackdrop} onPress={onClose} /><View style={styles.drawerCard}><View style={styles.drawerHandle} /><View style={styles.drawerHeader}><View style={styles.drawerHeaderCopy}><Text style={styles.drawerTitle}>Campaign order</Text><Text style={styles.drawerSubtitle}>Order #{order?.order_id || order?.id || '-'}</Text></View><Pressable onPress={onClose} style={styles.drawerClose}><Text style={styles.drawerCloseText}>×</Text></Pressable></View><ScrollView contentContainerStyle={styles.drawerContent}>{loading ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading order details...</Text></View> : <><View style={styles.detailCallout}><Text style={styles.detailCalloutEyebrow}>{isOvd ? '1226 OVD' : 'ASP Sanjeevani'}</Text><Text style={styles.detailCalloutTitle}>{order?.customer || order?.customer_name || 'Customer'}</Text><Text style={styles.detailCalloutMeta}>{order?.date || order?.order_date || 'Date unavailable'} · {money(order?.amount || order?.total)}</Text></View><View style={styles.detailFact}><Text style={styles.detailFactLabel}>Order To</Text><Text style={styles.detailFactValue}>{order?.order_to || order?.orderTo || '-'}</Text><Text style={styles.detailFactLabel}>Status</Text><Text style={styles.detailFactValue}>{statusLabel(order?.status)}</Text></View>{list(order?.items || order?.products).map((item, index) => <View key={`${item.product_id || item.id || index}-${index}`} style={styles.listRow}><View style={styles.rowMain}><Text style={styles.rowTitle}>{item.name || item.product || item.product_name || 'Product'}</Text><Text style={styles.rowDetail}>Quantity: {item.quantity || item.qty || 0} · Free: {item.free_quantity || item.free_qty || 0}</Text></View><Text style={styles.amount}>{money(item.amount || item.total)}</Text></View>)}<View style={styles.documentPanel}><View style={styles.panelHeader}><Text style={styles.panelTitle}>Uploaded documents</Text><Text style={styles.panelHint}>{documents.length} file{documents.length === 1 ? '' : 's'}</Text></View>{documents.length ? documents.map((document, index) => { const url = document.url || document.download_url; const isImage = /\.(jpe?g|png|webp)(\?|$)/i.test(url || document.path || ''); return <Pressable key={`${url || document.path || index}-${index}`} onPress={() => openDocument(document)} style={styles.documentRow}>{isImage ? <Image source={{ uri: url }} style={styles.documentThumbnail} resizeMode="cover" /> : <View style={styles.documentThumbnailPlaceholder}><Text style={styles.documentThumbnailText}>PDF</Text></View>}<View style={styles.rowMain}><Text style={styles.rowTitle}>{document.type || 'Prescription'}</Text><Text style={styles.rowDetail} numberOfLines={1}>{document.path || 'Uploaded document'}</Text></View><Text style={styles.documentOpenText}>Open</Text></Pressable>; }) : <Text style={styles.emptyText}>No uploaded documents found.</Text>}</View><Pressable disabled={uploading} onPress={upload} style={[styles.uploadButton, uploading && styles.saveButtonDisabled]}><Text style={styles.uploadButtonText}>{uploading ? 'Uploading invoice...' : 'Upload invoice'}</Text></Pressable><Pressable onPress={() => downloadCampaignReport(order)} style={styles.reportDownloadButton}><Text style={styles.reportDownloadText}>Download report PDF</Text></Pressable></>}</ScrollView></View></View></Modal>;
}

function campaignDateLabel(key, fallback) {
  if (!key) return fallback || 'Date unavailable';
  const date = new Date(`${key}T00:00:00`);
  return Number.isNaN(date.getTime()) ? fallback || key : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
}

/* eslint-disable no-unused-vars */
function LegacyCampaignScreenUnused2({ variant = 'asp' }) {
  const [resolvedVariant, setResolvedVariant] = useState(variant); const isOvd = resolvedVariant === 'ovd'; const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [formVisible, setFormVisible] = useState(false); const [selectedOrder, setSelectedOrder] = useState(null); const [detailLoading, setDetailLoading] = useState(false);
  const load = useCallback(async () => { setLoading(true); setError(''); try { const [orders, options] = await Promise.all([(isOvd ? authService.getOvdCampaignOrders : authService.getAspCampaignOrders)(), (isOvd ? authService.getOvdCampaignOptions : authService.getAspCampaignOptions)()]); setData({ ...(orders || {}), options: options || {} }); } catch (requestError) { setError(requestError.message || 'Unable to load campaign orders.'); } finally { setLoading(false); } }, [isOvd]);
  useEffect(() => { authService.getCampaignAccess().then((access) => access?.variant && setResolvedVariant(access.variant)).catch(() => {}); }, []);
  useEffect(() => { const timer = setTimeout(load, 0); return () => clearTimeout(timer); }, [load]);
  const orders = list(data?.orders); const total = orders.reduce((sum, order) => sum + number(order.amount || order.total), 0);
  const openOrder = async (order) => { setSelectedOrder(order); if (!order?.order_id) return; setDetailLoading(true); try { const detail = await (isOvd ? authService.getOvdCampaignOrder : authService.getAspCampaignOrder)(order.order_id); if (detail) setSelectedOrder(detail); } catch (requestError) { Alert.alert('Order details', requestError.message || 'Unable to load order details.'); } finally { setDetailLoading(false); } };
  const uploadInvoice = async (order) => { try { const file = await pickInvoice(); if (!file) return; await (isOvd ? authService.uploadOvdCampaignInvoice : authService.uploadAspCampaignInvoice)(order.order_id, file); Alert.alert('Invoice uploaded', 'The invoice was uploaded successfully.'); load(); } catch (requestError) { Alert.alert('Invoice upload', requestError.message || 'Unable to upload the invoice.'); } };
  return <ModuleShell title={isOvd ? '1226 OVD' : 'ASP Sanjeevani'} subtitle="Review campaign orders and product activity."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><StateView loading={loading && !data} error={error} onRetry={load}>{data ? <><View style={styles.summaryRow}><SummaryCard label="Orders" value={orders.length} detail="Campaign orders" /><SummaryCard label="Value" value={money(total)} detail="Total campaign value" tone="green" /><SummaryCard label="Products" value={list(data.options?.products).length} detail="Available products" tone="purple" /></View><View style={styles.campaignToolbar}><Text style={styles.panelTitle}>Campaign orders</Text><Pressable onPress={() => setFormVisible(true)} style={styles.addOrderButton}><Text style={styles.addOrderButtonText}>+ Add campaign</Text></Pressable></View>{orders.length ? orders.map((order, index) => <View key={`${order.order_id || order.id || index}-${index}`} style={styles.campaignOrderCard}><View style={styles.campaignOrderHeader}><View style={styles.iconCircle}><Text style={styles.iconText}>{isOvd ? 'O' : 'A'}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{order.customer || order.customer_name || 'Customer'}</Text><Text style={styles.rowDetail}>{order.date || order.order_date || 'Date unavailable'} - {order.order_to || order.orderTo || 'Order'}</Text></View><Text style={styles.amount}>{money(order.amount || order.total)}</Text></View><View style={styles.campaignActions}><Pressable onPress={() => openOrder(order)} style={styles.campaignAction}><Text style={styles.campaignActionText}>View order</Text></Pressable><Pressable onPress={() => downloadCampaignReport(order)} style={styles.campaignAction}><Text style={styles.campaignActionText}>Download report</Text></Pressable><Pressable onPress={() => uploadInvoice(order)} style={styles.campaignAction}><Text style={styles.campaignActionText}>Upload invoice</Text></Pressable></View></View>) : <View style={styles.emptyPanel}><Text style={styles.emptyText}>No campaign orders found.</Text></View>}</> : null}</StateView></ScrollView><CampaignForm variant={resolvedVariant} visible={formVisible} options={data?.options} onClose={() => setFormVisible(false)} onSaved={() => { setFormVisible(false); load(); }} /><CampaignOrderDrawer visible={Boolean(selectedOrder)} order={selectedOrder} isOvd={isOvd} loading={detailLoading} onClose={() => setSelectedOrder(null)} onInvoiceUploaded={load} /></ModuleShell>;
}

function CampaignScreen({ variant = 'asp' }) {
  const [resolvedVariant, setResolvedVariant] = useState(variant); const isOvd = resolvedVariant === 'ovd'; const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [formVisible, setFormVisible] = useState(false); const [selectedOrder, setSelectedOrder] = useState(null); const [detailLoading, setDetailLoading] = useState(false);
  const load = useCallback(async () => { setLoading(true); setError(''); try { const [orders, options] = await Promise.all([(isOvd ? authService.getOvdCampaignOrders : authService.getAspCampaignOrders)(), (isOvd ? authService.getOvdCampaignOptions : authService.getAspCampaignOptions)()]); setData({ ...(orders || {}), options: options || {} }); } catch (requestError) { setError(requestError.message || 'Unable to load campaign orders.'); } finally { setLoading(false); } }, [isOvd]);
  useEffect(() => { authService.getCampaignAccess().then((access) => access?.variant && setResolvedVariant(access.variant)).catch(() => {}); }, []);
  useEffect(() => { const timer = setTimeout(load, 0); return () => clearTimeout(timer); }, [load]);
  const orders = list(data?.orders); const total = orders.reduce((sum, order) => sum + number(order.amount || order.total), 0); const grouped = orders.reduce((groups, order) => { const key = order.date_key || order.order_date_key || orderDateKey(order.date || order.order_date) || 'unknown'; (groups[key] ||= []).push(order); return groups; }, {}); const groups = Object.entries(grouped).sort(([a], [b]) => b.localeCompare(a));
  const openOrder = async (order) => { setSelectedOrder(order); if (!order?.order_id) return; setDetailLoading(true); try { const detail = await (isOvd ? authService.getOvdCampaignOrder : authService.getAspCampaignOrder)(order.order_id); if (detail) setSelectedOrder(detail); } catch (requestError) { Alert.alert('Order details', requestError.message || 'Unable to load order details.'); } finally { setDetailLoading(false); } };
  const uploadInvoice = async (order) => { try { const file = await pickInvoice(); if (!file) return; await (isOvd ? authService.uploadOvdCampaignInvoice : authService.uploadAspCampaignInvoice)(order.order_id, file); Alert.alert('Invoice uploaded', 'The invoice was uploaded successfully.'); load(); } catch (requestError) { Alert.alert('Invoice upload', requestError.message || 'Unable to upload the invoice.'); } };
  return <ModuleShell title={isOvd ? '1226 OVD' : 'ASP Sanjeevani'} subtitle="Review campaign orders by date."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><StateView loading={loading && !data} error={error} onRetry={load}>{data ? <><View style={styles.summaryRow}><SummaryCard label="Orders" value={orders.length} detail="Campaign orders" /><SummaryCard label="Value" value={money(total)} detail="Total campaign value" tone="green" /><SummaryCard label="Dates" value={groups.length} detail="Order dates" tone="purple" /></View><View style={styles.campaignToolbar}><Text style={styles.panelTitle}>Orders by date</Text><Pressable onPress={() => setFormVisible(true)} style={styles.addOrderButton}><Text style={styles.addOrderButtonText}>+ Add campaign</Text></Pressable></View>{groups.length ? groups.map(([dateKey, dateOrders]) => <View key={dateKey} style={styles.campaignDateGroup}><View style={styles.campaignDateHeader}><View><Text style={styles.campaignDateTitle}>{campaignDateLabel(dateKey, dateOrders[0]?.date)}</Text><Text style={styles.campaignDateSubtitle}>{dateOrders.length} {dateOrders.length === 1 ? 'Order' : 'Orders'}</Text></View><Text style={styles.campaignDateBadge}>{dateOrders.length}</Text></View>{dateOrders.map((order, index) => <View key={`${order.order_id || order.id || index}-${index}`} style={styles.campaignOrderCard}><View style={styles.campaignOrderHeader}><View style={styles.iconCircle}><Text style={styles.iconText}>{isOvd ? 'O' : 'A'}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{order.customer || order.customer_name || 'Customer'}</Text><Text style={styles.rowDetail}>{order.order_to || order.orderTo || 'Order'} · {statusLabel(order.status)}</Text></View><Text style={styles.amount}>{money(order.amount || order.total)}</Text></View><View style={styles.campaignActions}><Pressable onPress={() => openOrder(order)} style={styles.campaignAction}><Text style={styles.campaignActionText}>View order</Text></Pressable><Pressable onPress={() => downloadCampaignReport(order)} style={styles.campaignAction}><Text style={styles.campaignActionText}>Download PDF</Text></Pressable><Pressable onPress={() => uploadInvoice(order)} style={styles.campaignAction}><Text style={styles.campaignActionText}>Upload invoice</Text></Pressable></View></View>)}</View>) : <View style={styles.emptyPanel}><Text style={styles.emptyText}>No campaign orders found.</Text></View>}</> : null}</StateView></ScrollView><CampaignForm variant={resolvedVariant} visible={formVisible} options={data?.options} onClose={() => setFormVisible(false)} onSaved={() => { setFormVisible(false); load(); }} /><CampaignOrderDrawer visible={Boolean(selectedOrder)} order={selectedOrder} isOvd={isOvd} loading={detailLoading} onClose={() => setSelectedOrder(null)} onInvoiceUploaded={load} /></ModuleShell>;
}

export function AspCampaignScreen() { return <CampaignScreen variant="asp" />; }
export function OvdCampaignScreen() { return <CampaignScreen variant="ovd" />; }

function orderDateKey(value) {
  if (!value) return null;
  const text = String(value).trim();
  const iso = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) return `${iso[1]}-${String(iso[2]).padStart(2, '0')}-${String(iso[3]).padStart(2, '0')}`;
  const legacy = text.match(/^(\d{1,2})[-/ ]([A-Za-z]{3,})[-/ ](\d{4})/);
  if (legacy) {
    const parsed = new Date(`${legacy[2]} ${legacy[1]}, ${legacy[3]}`);
    if (!Number.isNaN(parsed.getTime())) return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return null;
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
}

function displayOrderDate(value) {
  const key = orderDateKey(value);
  if (!key) return String(value || 'Order date unavailable');
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

function calendarCells(date) {
  const firstDay = new Date(date.getFullYear(), date.getMonth(), 1).getDay();
  const mondayOffset = (firstDay + 6) % 7;
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return Array.from({ length: Math.ceil((mondayOffset + daysInMonth) / 7) * 7 }, (_, index) => {
    const day = index - mondayOffset + 1;
    return day > 0 && day <= daysInMonth ? day : null;
  });
}

function formatCalendarMonth(date) {
  return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

function orderCustomer(order) {
  return order.customer || order.customer_name || order.customerName || 'Customer';
}

function orderId(order) {
  return order.order_id || order.orderId || order.id;
}

function orderSource(order, type) {
  return order?.source || (type === 'POB' ? 'CP' : 'CS');
}

function statusLabel(status) {
  const labels = { A: 'Confirmed', P: 'Pending', R: 'Rejected', D: 'Draft' };
  return labels[status] || status || 'Submitted';
}

function dateString(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function orderExportUrl(detail, format) {
  const urls = detail?.downloads || detail?.download_urls || detail?.exports || {};
  return detail?.[`${format}_url`] || detail?.[`${format}Url`] || urls?.[format] || urls?.[format.toUpperCase()] || null;
}

function PobSobToggle({ value, onChange }) {
  return <View style={styles.orderToggle} accessibilityRole="tablist">
    {['POB', 'SOB'].map((type) => <Pressable key={type} accessibilityRole="tab" accessibilityState={{ selected: value === type }} onPress={() => onChange(type)} style={[styles.orderToggleItem, value === type && (type === 'POB' ? styles.orderTogglePob : styles.orderToggleSob)]}>
      <Text style={[styles.orderToggleText, value === type && styles.orderToggleTextActive]}>{value === type ? '✓  ' : ''}{type}</Text>
    </Pressable>)}
  </View>;
}

function choiceId(option) {
  return option?.id ?? option?.customer_id ?? option?.product_id;
}

export function LegacyChoiceList({ label, value, placeholder, options, onSelect, disabled }) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => String(choiceId(option)) === String(value));
  return <View style={styles.choiceWrap}><Text style={styles.formLabel}>{label}</Text><Pressable disabled={disabled} onPress={() => setOpen((current) => !current)} style={[styles.choiceButton, disabled && styles.choiceButtonDisabled]}><Text style={[styles.choiceText, !selected && styles.choicePlaceholder]} numberOfLines={1}>{selected?.name || placeholder}</Text><Text style={styles.choiceChevron}>{open ? '⌃' : '⌄'}</Text></Pressable>{open ? <View style={styles.choiceMenu}>{options.length ? options.map((option, index) => { const id = choiceId(option); return <Pressable key={id ?? `${label}-${index}`} onPress={() => { onSelect(id); setOpen(false); }} style={styles.choiceOption}><Text style={styles.choiceOptionText} numberOfLines={1}>{option.name}</Text></Pressable>; }) : <Text style={styles.choiceEmpty}>No options available.</Text>}</View> : null}</View>;
}

function ChoiceList({ label, value, placeholder, options, onSelect, disabled, loading = false }) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => String(choiceId(option)) === String(value));
  return <>
    <View style={styles.choiceWrap}>
      <Text style={styles.formLabel}>{label}</Text>
      <Pressable disabled={disabled} onPress={() => setOpen(true)} style={[styles.choiceButton, disabled && styles.choiceButtonDisabled]}>
        <Text style={[styles.choiceText, !selected && styles.choicePlaceholder]} numberOfLines={1}>{selected?.name || placeholder}</Text>
        {loading ? <ActivityIndicator size="small" color={colors.blue} /> : <Text style={styles.choiceChevron}>{'\u203A'}</Text>}
      </Pressable>
    </View>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.choiceModalBackdrop}>
        <View style={styles.choiceModalCard}>
          <View style={styles.choiceModalHeader}><Text style={styles.choiceModalTitle}>{label}</Text><Pressable onPress={() => setOpen(false)} accessibilityLabel={`Close ${label} options`}><Text style={styles.choiceModalClose}>{'\u00D7'}</Text></Pressable></View>
          <ScrollView style={styles.choiceModalList} keyboardShouldPersistTaps="handled">
            {options.length ? options.map((option, index) => { const id = choiceId(option); return <Pressable key={id ?? `${label}-${index}`} onPress={() => { onSelect(id); setOpen(false); }} style={styles.choiceOption}><Text style={styles.choiceOptionText} numberOfLines={2}>{option.name}</Text></Pressable>; }) : <Text style={styles.choiceEmpty}>No options available.</Text>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}

export function LegacyPobSobForm({ visible, onClose, onSaved }) {
  const { user } = useAuth();
  const [options, setOptions] = useState(null); const [customerId, setCustomerId] = useState(null); const [orderToId, setOrderToId] = useState(null); const [category, setCategory] = useState(null); const [quantities, setQuantities] = useState({}); const [freeQuantities, setFreeQuantities] = useState({}); const [loading, setLoading] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const loadOptions = useCallback(async (selectedCustomerId) => { setLoading(true); setError(''); try { const next = await authService.getPobSobOptions(selectedCustomerId); setOptions(next); setOrderToId(null); } catch (requestError) { setError(requestError.message || 'Unable to load order options.'); } finally { setLoading(false); } }, []);
  useEffect(() => { if (!visible) return undefined; const request = setTimeout(() => loadOptions(), 0); return () => clearTimeout(request); }, [loadOptions, visible]);
  const products = list(options?.products); const categories = [...new Set(products.map((product) => product.category).filter(Boolean))]; const visibleProducts = products.filter((product) => !category || product.category === category);
    const save = async () => { if (customerId == null || orderToId == null) { setError('Select a customer and an order-to party.'); return; } const items = []; for (const product of products) { const quantityText = String(quantities[product.product_id] ?? '').trim(); const freeText = String(freeQuantities[product.product_id] ?? '').trim(); const quantity = quantityText === '' ? 0 : Number(quantityText); const freeQuantity = freeText === '' ? 0 : Number(freeText); if (!Number.isFinite(quantity) || !Number.isFinite(freeQuantity) || quantity < 0 || freeQuantity < 0 || (quantity === 0 && freeQuantity > 0)) { setError('Enter valid quantities. Free quantity needs a regular quantity.'); return; } if (quantity > 0) items.push({ product_id: product.product_id, quantity, free_quantity: freeQuantity }); } if (!items.length) { setError('Enter a quantity for at least one product.'); return; } setSaving(true); setError(''); try { await authService.savePobSobOrder({ date: options?.date || dateString(new Date()), customer_id: customerId, order_to_id: orderToId, items }); void recordGpsEvent('on_demand', user, customerId); onSaved(); } catch (requestError) { setError(requestError.message || 'Unable to save the order.'); } finally { setSaving(false); } };
  return <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}><View style={styles.formSurface}><View style={styles.formHeader}><View><Text style={styles.formTitle}>Add POB / SOB</Text><Text style={styles.formSubtitle}>{options?.date || 'Choose products for today'}</Text></View><Pressable accessibilityLabel="Close order form" onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>×</Text></Pressable></View>{loading && !options ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading order options…</Text></View> : <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled"><View style={styles.formCard}><Text style={styles.formSectionTitle}>Order setup</Text><ChoiceList label="Customer" value={customerId} placeholder="Select customer" options={list(options?.customers)} onSelect={(value) => { setCustomerId(value); loadOptions(value); }} disabled={loading} /><ChoiceList label="Order to" value={orderToId} placeholder={loading ? 'Loading order-to parties…' : 'Select order-to party'} options={list(options?.order_to_options)} onSelect={setOrderToId} disabled={loading || customerId == null} /></View>{categories.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryChips}><Pressable onPress={() => setCategory(null)} style={[styles.categoryChip, !category && styles.categoryChipActive]}><Text style={[styles.categoryChipText, !category && styles.categoryChipTextActive]}>All</Text></Pressable>{categories.map((item) => <Pressable key={item} onPress={() => setCategory(item)} style={[styles.categoryChip, category === item && styles.categoryChipActive]}><Text style={[styles.categoryChipText, category === item && styles.categoryChipTextActive]}>{item}</Text></Pressable>)}</ScrollView> : null}<Text style={styles.formSectionTitle}>Products</Text>{visibleProducts.length ? visibleProducts.map((product) => <View key={product.product_id} style={styles.formProduct}><View style={styles.formProductCopy}><Text style={styles.formProductName}>{product.name}</Text><Text style={styles.formProductRate}>Rate {money(product.rate)}</Text></View><View style={styles.quantityFields}><TextInput accessibilityLabel={`${product.name} quantity`} placeholder="Qty" placeholderTextColor={colors.muted} keyboardType="decimal-pad" value={String(quantities[product.product_id] ?? '')} onChangeText={(value) => setQuantities((current) => ({ ...current, [product.product_id]: value }))} style={styles.quantityInput} /><TextInput accessibilityLabel={`${product.name} free quantity`} placeholder="Free" placeholderTextColor={colors.muted} keyboardType="decimal-pad" value={String(freeQuantities[product.product_id] ?? '')} onChangeText={(value) => setFreeQuantities((current) => ({ ...current, [product.product_id]: value }))} style={styles.quantityInput} /></View></View>) : <View style={styles.emptyPanel}><Text style={styles.emptyText}>No products are available today.</Text></View>}{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving || loading} onPress={save} style={[styles.saveButton, (saving || loading) && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Saving…' : 'Save Draft'}</Text></Pressable></ScrollView>}</View></Modal>;
}

function PobSobForm({ visible, initialOrder, onClose, onSaved }) {
  const { user } = useAuth();
  const [options, setOptions] = useState(null);
  const [customerId, setCustomerId] = useState(null);
  const [orderToId, setOrderToId] = useState(null);
  const [category, setCategory] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [freeQuantities, setFreeQuantities] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadOptions = useCallback(async (selectedCustomerId) => {
    setLoading(true);
    setError('');
    try {
      const next = await authService.getPobSobOptions(selectedCustomerId);
      setOptions(next);
      const editingCustomer = initialOrder?.customer_id != null && String(initialOrder.customer_id) === String(selectedCustomerId);
      setOrderToId(editingCustomer ? initialOrder.order_to_id : null);
      if (editingCustomer && initialOrder?.items?.length) {
        setQuantities(Object.fromEntries(initialOrder.items.map((item) => [item.product_id, String(item.quantity ?? '')])));
        setFreeQuantities(Object.fromEntries(initialOrder.items.map((item) => [item.product_id, String(item.free_quantity ?? '')])));
      }
    } catch (requestError) {
      setOptions(null);
      setError(requestError.message || 'Unable to load order options.');
    } finally {
      setLoading(false);
    }
  }, [initialOrder]);

  useEffect(() => {
    if (!visible) return undefined;
    const request = setTimeout(() => {
      setCustomerId(initialOrder?.customer_id ?? null);
      setOrderToId(initialOrder?.order_to_id ?? null);
      setCategory(null);
      setQuantities({});
      setFreeQuantities({});
      loadOptions(initialOrder?.customer_id);
    }, 0);
    return () => clearTimeout(request);
  }, [initialOrder, loadOptions, visible]);

  const products = list(options?.products);
  const categories = [...new Set(products.map((product) => product.category).filter(Boolean))];
  const visibleProducts = products.filter((product) => !category || product.category === category);
  const selectCustomer = (value) => {
    setCustomerId(value);
    setOrderToId(null);
    setCategory(null);
    setQuantities({});
    setFreeQuantities({});
    loadOptions(value);
  };
  const save = async () => {
    if (customerId == null || orderToId == null) { setError('Select a customer and an order-to party.'); return; }
    const items = [];
    for (const product of products) {
      const quantityText = String(quantities[product.product_id] ?? '').trim();
      const freeText = String(freeQuantities[product.product_id] ?? '').trim();
      const quantity = quantityText === '' ? 0 : Number(quantityText);
      const freeQuantity = freeText === '' ? 0 : Number(freeText);
      if (!Number.isFinite(quantity) || !Number.isFinite(freeQuantity) || quantity < 0 || freeQuantity < 0 || (quantity === 0 && freeQuantity > 0)) { setError('Enter valid quantities. Free quantity needs a regular quantity.'); return; }
      if (quantity > 0) items.push({ product_id: product.product_id, quantity, free_quantity: freeQuantity });
    }
    if (!items.length) { setError('Enter a quantity for at least one product.'); return; }
    setSaving(true);
    setError('');
    try {
      await authService.savePobSobOrder({ ...(initialOrder?.order_id ? { order_id: initialOrder.order_id } : {}), date: options?.date || dateString(new Date()), customer_id: customerId, order_to_id: orderToId, items });
      void recordGpsEvent('on_demand', user, customerId);
      onSaved();
    } catch (requestError) {
      setError(requestError.message || 'Unable to save the order.');
    } finally {
      setSaving(false);
    }
  };

  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <View style={styles.drawerOverlay}>
      <Pressable style={styles.drawerBackdrop} onPress={onClose} />
      <View style={styles.editorDrawerCard}>
        <View style={styles.drawerHandle} />
        <View style={styles.drawerHeader}><View style={styles.drawerHeaderCopy}><Text style={styles.drawerTitle}>{initialOrder ? 'Edit POB / SOB' : 'Add POB / SOB'}</Text><Text style={styles.drawerSubtitle}>{options?.date || initialOrder?.date || 'Choose products for today'}</Text></View><Pressable accessibilityLabel="Close order form" onPress={onClose} style={styles.drawerClose}><Text style={styles.drawerCloseText}>{'\u00D7'}</Text></Pressable></View>
      {loading && !options ? <View style={styles.drawerLoading}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading customers and order options...</Text></View> : <ScrollView contentContainerStyle={styles.drawerContent} keyboardShouldPersistTaps="handled">
        <View style={styles.formCard}><Text style={styles.formSectionTitle}>Order setup</Text><ChoiceList label="Customer" value={customerId} placeholder={loading ? 'Loading customers...' : 'Select customer'} options={list(options?.customers)} onSelect={selectCustomer} disabled={loading} loading={loading} /><ChoiceList label="Order to" value={orderToId} placeholder={loading ? 'Loading order-to parties...' : 'Select order-to party'} options={list(options?.order_to_options)} onSelect={setOrderToId} disabled={loading || customerId == null} loading={loading} />{customerId != null && !loading && !list(options?.order_to_options).length ? <Text style={styles.formError}>No eligible order-to parties are available for this customer.</Text> : null}</View>
        {categories.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryChips}><Pressable onPress={() => setCategory(null)} style={[styles.categoryChip, !category && styles.categoryChipActive]}><Text style={[styles.categoryChipText, !category && styles.categoryChipTextActive]}>All</Text></Pressable>{categories.map((item) => <Pressable key={item} onPress={() => setCategory(item)} style={[styles.categoryChip, category === item && styles.categoryChipActive]}><Text style={[styles.categoryChipText, category === item && styles.categoryChipTextActive]}>{item}</Text></Pressable>)}</ScrollView> : null}
        <Text style={styles.formSectionTitle}>Products</Text>{visibleProducts.length ? visibleProducts.map((product) => { const quantity = number(quantities[product.product_id]); const amount = quantity * number(product.rate); return <View key={product.product_id} style={styles.formProduct}><View style={styles.formProductCopy}><Text style={styles.formProductName}>{product.name}</Text><Text style={styles.formProductRate}>Rate {money(product.rate)}</Text><Text style={styles.formProductCalculated}>Amount {money(amount)}</Text></View><View style={styles.quantityFields}><TextInput accessibilityLabel={`${product.name} quantity`} placeholder="Qty" placeholderTextColor={colors.muted} keyboardType="decimal-pad" value={String(quantities[product.product_id] ?? '')} onChangeText={(value) => setQuantities((current) => ({ ...current, [product.product_id]: value }))} style={styles.quantityInput} /><TextInput accessibilityLabel={`${product.name} free quantity`} placeholder="Free" placeholderTextColor={colors.muted} keyboardType="decimal-pad" value={String(freeQuantities[product.product_id] ?? '')} onChangeText={(value) => setFreeQuantities((current) => ({ ...current, [product.product_id]: value }))} style={styles.quantityInput} /></View></View>; }) : <View style={styles.emptyPanel}><Text style={styles.emptyText}>{loading ? 'Loading products...' : 'Select a customer to load products.'}</Text></View>}
        {error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving || loading} onPress={save} style={[styles.saveButton, (saving || loading) && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Saving...' : 'Save Draft'}</Text></Pressable>
      </ScrollView>}
      </View>
    </View>
  </Modal>;
}

function shortCalendarAmount(value) {
  const amount = number(value);
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}k`;
  return `₹${Math.round(amount)}`;
}

function OrderCalendar({ compact = false, date, activeType, days, selectedDate, onSelectDate, onDownloadDay, downloadingDate }) {
  const ordersByDate = new Map(days.map((day) => {
    const orders = list(day.orders).filter((order) => (order.type || '').toUpperCase() === activeType);
    return [orderDateKey(day.date), { count: orders.length, amount: orders.reduce((sum, order) => sum + number(order.amount), 0), orders }];
  }));
  const cells = calendarCells(date);
  return <View style={[styles.tourCalendar, styles.pobCalendar, compact && styles.tourCalendarCompact]}>
    <View style={styles.weekRow}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, index) => <Text key={`${label}-${index}`} style={styles.weekLabel}>{label}</Text>)}</View>
    <View style={styles.tourCalendarGrid}>{cells.map((day, index) => {
      const key = day ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}` : `empty-${index}`;
      const summary = day ? ordersByDate.get(key) : null;
      const enabled = Boolean(summary?.count);
      const selected = key === selectedDate;
      if (!day) return <View key={key} style={[styles.tourCalendarBlank, compact && styles.tourCalendarBlankCompact]} />;
      return <View key={key} style={[styles.tourCalendarCell, styles.pobCalendarCell, compact && styles.tourCalendarCellCompact, enabled && (activeType === 'POB' ? styles.pobCalendarCellPob : styles.pobCalendarCellSob), selected && styles.pobCalendarCellSelected]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${activeType} orders on ${day}`} accessibilityState={{ disabled: !enabled, selected }} disabled={!enabled} onPress={() => onSelectDate(key)} style={styles.pobCalendarTileBody}>
          <Text style={[styles.tourCalendarDay, styles.pobCalendarDay]}>{String(day).padStart(2, '0')}</Text>
          {enabled ? <View style={styles.pobCalendarContent}><Text style={styles.pobCalendarCount}>{summary.count} {summary.count === 1 ? 'order' : 'orders'}</Text><Text style={styles.pobCalendarAmount} numberOfLines={1}>{shortCalendarAmount(summary.amount)}</Text></View> : <Text style={styles.pobCalendarEmpty}>No orders</Text>}
        </Pressable>
        {enabled ? <Pressable accessibilityRole="button" accessibilityLabel={`Download ${activeType} PDF for ${day}`} disabled={downloadingDate === key} onPress={() => onDownloadDay(key, summary.orders)} style={styles.pobCalendarDownloadButton}><Text style={styles.pobCalendarDownloadText}>{downloadingDate === key ? '…' : '⇩'}</Text></Pressable> : null}
      </View>;
    })}</View>
    <View style={styles.pobCalendarLegend}><Text style={activeType === 'POB' ? styles.legendItem : styles.legendHoliday}>● {activeType} orders</Text><Text style={styles.legendOpen}>● No orders · disabled</Text></View>
  </View>;
}

function OrderDetails({ detail, activeType, onExport, onEdit, onConfirm, confirming }) {
  const products = list(detail?.products || detail?.items || detail?.order_items);
  const customer = detail?.customer || detail?.customer_name || 'Customer';
  const exportPdf = orderExportUrl(detail, 'pdf');
  const exportExcel = orderExportUrl(detail, 'excel') || orderExportUrl(detail, 'xlsx');
  return <View style={styles.detailPanel}>
    <View style={styles.detailHeader}><View style={styles.detailHeaderCopy}><Text style={styles.detailTitle}>Order Details</Text><Text style={styles.detailSubtitle}>{activeType} · {displayOrderDate(detail?.order_date || detail?.date || detail?.created_at)}</Text></View><View style={styles.exportActions}><Pressable onPress={() => onExport('PDF', exportPdf)} style={styles.exportButton}><Text style={styles.exportButtonText}>PDF</Text></Pressable><Pressable onPress={() => onExport('Excel', exportExcel)} style={styles.exportButton}><Text style={styles.exportButtonText}>Excel</Text></Pressable></View></View>
    <View style={styles.detailHero}><View><Text style={styles.detailOrderId}>Order #{detail?.order_id || detail?.orderId || '—'}</Text><Text style={styles.detailMeta}>{statusLabel(detail?.status)}</Text></View><Text style={styles.detailTotal}>{money(detail?.total ?? detail?.amount)}</Text></View>
    <View style={styles.detailFacts}><Text style={styles.factLabel}>Customer</Text><Text style={styles.factValue}>{customer}</Text><Text style={styles.factLabel}>Order To</Text><Text style={styles.factValue}>{detail?.order_to || detail?.orderTo || '—'}</Text><Text style={styles.factLabel}>Employee</Text><Text style={styles.factValue}>{detail?.employee || detail?.employee_name || '—'}</Text></View>
    {detail?.can_edit && onEdit && onConfirm ? <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md }}><Pressable onPress={onEdit} style={{ flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 11, backgroundColor: '#EAF1F5', borderWidth: 1, borderColor: colors.border }}><Text style={{ color: colors.navy, fontSize: 12, fontWeight: '900' }}>Edit draft</Text></Pressable><Pressable disabled={confirming} onPress={onConfirm} style={[{ flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 11, backgroundColor: colors.green }, confirming && styles.saveButtonDisabled]}><Text style={{ color: colors.navy, fontSize: 12, fontWeight: '900' }}>{confirming ? 'Confirming...' : 'Confirm order'}</Text></Pressable></View> : null}
    <View style={styles.productHeading}><Text style={styles.panelTitle}>Products</Text><Text style={styles.panelHint}>{products.length} items</Text></View>
    {products.length ? products.map((product, index) => <View key={`${product.product_id || product.id || index}-${index}`} style={styles.productRow}><View style={styles.productIcon}><Text style={styles.productIconText}>▣</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{product.product || product.name || product.product_name || 'Product'}</Text><Text style={styles.rowDetail}>{product.quantity || product.qty || 0} × {money(product.rate || product.price || 0)}{product.free_quantity || product.free_qty ? ` · Free ${product.free_quantity || product.free_qty}` : ''}</Text></View><Text style={styles.amount}>{money(product.amount ?? product.total)}</Text></View>) : <Text style={styles.emptyText}>No product details returned for this order.</Text>}
  </View>;
}

export function LegacyPobSobScreen() {
  const [date, setDate] = useState(new Date()); const [activeType, setActiveType] = useState('POB'); const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [selectedDate, setSelectedDate] = useState(null); const [selectedOrder, setSelectedOrder] = useState(null); const [detailLoading, setDetailLoading] = useState(false); const [formVisible, setFormVisible] = useState(false);
  const load = useCallback(async (target = date) => { setLoading(true); setError(''); setSelectedOrder(null); setSelectedDate(null); try { setData(await authService.getPobSob(monthKey(target))); } catch (e) { setError(e.message || 'Unable to load POB/SOB.'); } finally { setLoading(false); } }, [date]);
  useEffect(() => { const request = setTimeout(() => load(), 0); return () => clearTimeout(request); }, [load]);
  const days = list(data?.days); const orders = days.flatMap((day) => list(day.orders)); const pob = orders.filter((order) => (order.type || '').toUpperCase() === 'POB').reduce((sum, order) => sum + number(order.amount), 0); const sob = orders.filter((order) => (order.type || '').toUpperCase() === 'SOB').reduce((sum, order) => sum + number(order.amount), 0); const activeDays = days.filter((day) => list(day.orders).some((order) => (order.type || '').toUpperCase() === activeType)); const selectedOrders = selectedDate ? list(activeDays.find((day) => orderDateKey(day.date) === selectedDate)?.orders).filter((order) => (order.type || '').toUpperCase() === activeType) : [];
  const changeType = (type) => { setActiveType(type); setSelectedOrder(null); setSelectedDate(null); };
  const openOrder = async (order) => { const id = orderId(order); if (id == null) return; setDetailLoading(true); setError(''); try { setSelectedOrder(await authService.getPobSobOrder(id, orderSource(order, activeType))); } catch (e) { setError(e.message || 'Unable to load order details.'); } finally { setDetailLoading(false); } };
  const exportOrder = async (format, url) => { if (!url) { Alert.alert(`${format} export`, 'The export link is not available for this order yet.'); return; } try { await Linking.openURL(url); } catch { Alert.alert(`${format} export`, 'Unable to open the download link.'); } };
  return <ModuleShell title="POB / SOB" subtitle="Review purchase and sales orders by date."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}><View style={styles.monthSelector}><Pressable accessibilityLabel="Previous month" onPress={() => setDate((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} style={styles.monthArrow}><Text style={styles.monthArrowText}>‹</Text></Pressable><Text style={styles.monthSelectorTitle}>{formatCalendarMonth(date)}</Text><Pressable accessibilityLabel="Next month" onPress={() => setDate((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))} style={styles.monthArrow}><Text style={styles.monthArrowText}>›</Text></Pressable></View><StateView loading={loading && !data} error={error} onRetry={() => load()}>{data ? <><View style={styles.summaryRow}><SummaryCard label="POB" value={money(pob)} detail="Purchase orders" /><SummaryCard label="SOB" value={money(sob)} detail="Sales orders" tone="green" /><SummaryCard label="Orders" value={orders.length} detail="This month" tone="purple" /></View><View style={styles.toggleRow}><PobSobToggle value={activeType} onChange={changeType} /><Pressable onPress={() => setFormVisible(true)} style={styles.addOrderButton}><Text style={styles.addOrderButtonText}>＋ Add order</Text></Pressable></View><OrderCalendar date={date} activeType={activeType} days={days} selectedDate={selectedDate} onSelectDate={(day) => { setSelectedDate(day); setSelectedOrder(null); }} />{selectedDate ? <View style={styles.orderListPanel}><View style={styles.orderListHeader}><View><Text style={styles.panelTitle}>{displayOrderDate(selectedDate)}</Text><Text style={styles.panelHint}>{selectedOrders.length} {activeType} order{selectedOrders.length === 1 ? '' : 's'}</Text></View><Text style={styles.amount}>{money(selectedOrders.reduce((sum, order) => sum + number(order.amount), 0))}</Text></View>{selectedOrders.length ? selectedOrders.map((order, index) => <Pressable key={`${orderId(order) || index}-${index}`} onPress={() => openOrder(order)} style={styles.orderItem}><View style={styles.orderIndex}><Text style={styles.orderIndexText}>{index + 1}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{orderCustomer(order)}</Text><Text style={styles.rowDetail}>Order to: {order.order_to || order.orderTo || '—'}</Text><Text style={styles.rowDetail}>{statusLabel(order.status)}</Text></View><Text style={styles.amount}>{money(order.amount)}</Text></Pressable>) : <Text style={styles.emptyText}>No {activeType} orders for this date.</Text>}</View> : <Text style={styles.calendarHint}>Select a highlighted date to view its orders.</Text>}{detailLoading ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading order details…</Text></View> : null}{selectedOrder ? <OrderDetails detail={selectedOrder} activeType={activeType} onExport={exportOrder} /> : null}</> : null}</StateView></ScrollView><PobSobForm key={formVisible ? 'open' : 'closed'} visible={formVisible} onClose={() => setFormVisible(false)} onSaved={() => { setFormVisible(false); load(); }} /></ModuleShell>;
}

export function PobSobScreen() {
  const { isPhone, isLandscape } = useResponsiveLayout();
  const compactCalendar = isPhone && !isLandscape;
  const [date, setDate] = useState(new Date());
  const [activeType, setActiveType] = useState('POB');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedDate, setSelectedDate] = useState(null);
  const [calendarOpen, setCalendarOpen] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [formVisible, setFormVisible] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [downloadingDate, setDownloadingDate] = useState(null);

  const load = useCallback(async (target = date) => {
    setLoading(true);
    setError('');
    setSelectedOrder(null);
    setSelectedDate(null);
    setCalendarOpen(true);
    try {
      setData(await authService.getPobSob(monthKey(target)));
    } catch (requestError) {
      setError(requestError.message || 'Unable to load POB/SOB.');
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    const request = setTimeout(() => load(), 0);
    return () => clearTimeout(request);
  }, [load]);

  const days = list(data?.days);
  const orders = days.flatMap((day) => list(day.orders));
  const pob = orders.filter((order) => (order.type || '').toUpperCase() === 'POB').reduce((sum, order) => sum + number(order.amount), 0);
  const sob = orders.filter((order) => (order.type || '').toUpperCase() === 'SOB').reduce((sum, order) => sum + number(order.amount), 0);
  const activeDays = days.filter((day) => list(day.orders).some((order) => (order.type || '').toUpperCase() === activeType));
  const selectedOrders = selectedDate ? list(activeDays.find((day) => orderDateKey(day.date) === selectedDate)?.orders).filter((order) => (order.type || '').toUpperCase() === activeType) : [];
  const changeType = (type) => { setActiveType(type); setSelectedOrder(null); setSelectedDate(null); setCalendarOpen(true); };
  const selectDate = (day) => { setSelectedDate(day); setSelectedOrder(null); setCalendarOpen(false); };
  const showCalendar = () => {
    setCalendarOpen(true);
    setSelectedDate(null);
    setSelectedOrder(null);
  };
  const startNewOrder = () => { setEditingOrder(null); setFormVisible(true); };
  const openOrder = async (order) => {
    const id = orderId(order);
    if (id == null) return;
    setDetailLoading(true);
    setError('');
    try {
      setSelectedOrder(await authService.getPobSobOrder(id, orderSource(order, activeType)));
    } catch (requestError) {
      setError(requestError.message || 'Unable to load order details.');
    } finally {
      setDetailLoading(false);
    }
  };
  const confirmOrder = async () => {
    const id = orderId(selectedOrder);
    if (id == null) return;
    setConfirming(true);
    setError('');
    try {
      await authService.confirmPobSobOrder(id);
      setSelectedOrder(null);
      await load();
      Alert.alert('Order confirmed', 'The POB order was confirmed successfully.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to confirm the order.');
    } finally {
      setConfirming(false);
    }
  };
  const exportOrder = async (format, url) => {
    if (!url) { Alert.alert(`${format} export`, 'The export link is not available for this order yet.'); return; }
    try { await Linking.openURL(url); } catch { Alert.alert(`${format} export`, 'Unable to open the download link.'); }
  };
  const downloadDay = async (dayKey, dayOrders) => {
    setDownloadingDate(dayKey);
    try {
      await createPobSobDayPdf({ date: dayKey, activeType, orders: dayOrders, getOrder: (order) => authService.getPobSobOrder(orderId(order), orderSource(order, activeType)) });
    } catch (requestError) {
      Alert.alert('Download PDF', requestError.message || 'Unable to create the order PDF.');
    } finally {
      setDownloadingDate(null);
    }
  };

  return <ModuleShell title="POB / SOB" subtitle="Review purchase and sales orders by date.">
    <ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}>
      <View style={styles.monthSelector}><Pressable accessibilityLabel="Previous month" onPress={() => setDate((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} style={styles.monthArrow}><Text style={styles.monthArrowText}>{'\u2039'}</Text></Pressable><Text style={styles.monthSelectorTitle}>{formatCalendarMonth(date)}</Text><Pressable accessibilityLabel="Next month" onPress={() => setDate((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))} style={styles.monthArrow}><Text style={styles.monthArrowText}>{'\u203A'}</Text></Pressable></View>
      <StateView loading={loading && !data} error={error} onRetry={() => load()}>{data ? <>
        <View style={styles.summaryRow}><SummaryCard label="POB" value={money(pob)} detail="Purchase orders" /><SummaryCard label="SOB" value={money(sob)} detail="Sales orders" tone="green" /><SummaryCard label="Orders" value={orders.length} detail="This month" tone="purple" /></View>
        <View style={styles.toggleRow}><PobSobToggle value={activeType} onChange={changeType} /><Pressable onPress={startNewOrder} style={styles.addOrderButton}><Text style={styles.addOrderButtonText}>+ Add order</Text></Pressable></View>
        {calendarOpen ? <OrderCalendar compact={compactCalendar} date={date} activeType={activeType} days={days} selectedDate={selectedDate} onSelectDate={selectDate} onDownloadDay={downloadDay} downloadingDate={downloadingDate} /> : <View style={styles.calendarCollapsed}><View><Text style={styles.calendarCollapsedText}>{selectedDate ? displayOrderDate(selectedDate) : formatCalendarMonth(date)}</Text><Text style={styles.panelHint}>{selectedDate ? `${activeType} orders` : 'Order calendar'}</Text></View><Pressable accessibilityLabel="Show order calendar" onPress={showCalendar} style={styles.calendarIconButton}><Text style={styles.calendarIconText}>{'\u25A6'}</Text></Pressable></View>}
        {selectedOrder ? <View style={styles.detailView}><Pressable accessibilityRole="button" accessibilityLabel="Back to order list" onPress={() => setSelectedOrder(null)} style={styles.detailBackButton}><Text style={styles.detailBackText}>{'\u2039'} Order list</Text></Pressable><OrderDetails detail={selectedOrder} activeType={activeType} onExport={exportOrder} onEdit={() => { setEditingOrder(selectedOrder); setFormVisible(true); setSelectedOrder(null); }} onConfirm={confirmOrder} confirming={confirming} /></View> : selectedDate ? <View style={styles.orderListPanel}><View style={styles.orderListHeader}><View><Text style={styles.panelTitle}>{displayOrderDate(selectedDate)}</Text><Text style={styles.orderListCount}>{selectedOrders.length} {activeType} order{selectedOrders.length === 1 ? '' : 's'}</Text></View><Text style={styles.orderListAmount}>{money(selectedOrders.reduce((sum, order) => sum + number(order.amount), 0))}</Text></View>{selectedOrders.length ? selectedOrders.map((order, index) => <Pressable key={`${orderId(order) || index}-${index}`} onPress={() => openOrder(order)} style={styles.orderItem}><View style={styles.orderIndex}><Text style={styles.orderIndexText}>{index + 1}</Text></View><View style={styles.rowMain}><Text style={styles.orderRowTitle}>{orderCustomer(order)}</Text><Text style={styles.rowDetail}>Order to: {order.order_to || order.orderTo || '-'}</Text><Text style={styles.rowDetail}>{statusLabel(order.status)}</Text></View><Text style={styles.orderRowAmount}>{money(order.amount)}</Text></Pressable>) : <Text style={styles.emptyText}>No {activeType} orders for this date.</Text>}</View> : <Text style={styles.calendarHint}>Select a highlighted date to view its orders.</Text>}
        {detailLoading ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading order details...</Text></View> : null}
      </> : null}</StateView>
    </ScrollView>
    <PobSobForm key={`${formVisible ? 'open' : 'closed'}-${editingOrder?.order_id || 'new'}`} visible={formVisible} initialOrder={editingOrder} onClose={() => { setFormVisible(false); setEditingOrder(null); }} onSaved={() => { setFormVisible(false); setEditingOrder(null); load(); }} />
  </ModuleShell>;
}

const styles = StyleSheet.create({
  formProductCalculated: { color: colors.blue, fontSize: 10, fontWeight: '800', marginTop: 3 },
  uploadButton: { alignItems: 'center', paddingVertical: 11, paddingHorizontal: spacing.md, borderRadius: 11, backgroundColor: '#E5F2FC', borderWidth: 1, borderColor: '#B7D8F2' },
  uploadButtonText: { color: colors.blue, fontSize: 12, fontWeight: '900' },
  campaignDateGroup: { marginBottom: spacing.md, padding: spacing.sm, borderRadius: 16, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border },
  campaignDateHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  campaignDateTitle: { color: colors.navy, fontSize: 16, fontWeight: '900' },
  campaignDateSubtitle: { color: colors.muted, fontSize: 11, marginTop: 3 },
  campaignDateBadge: { minWidth: 30, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 15, backgroundColor: colors.navy, color: colors.white, fontSize: 12, fontWeight: '900', textAlign: 'center' },
  documentPanel: { marginTop: spacing.md, padding: spacing.sm, borderRadius: 14, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border },
  documentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 64, paddingVertical: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border },
  documentThumbnail: { width: 52, height: 52, borderRadius: 8, backgroundColor: '#E5EDF2' },
  documentThumbnailPlaceholder: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: '#E5EDF2' },
  documentThumbnailText: { color: colors.navy, fontSize: 12, fontWeight: '900' },
  documentOpenText: { color: colors.blue, fontSize: 11, fontWeight: '900' },
  reportDownloadButton: { alignItems: 'center', marginTop: spacing.sm, paddingVertical: 12, borderRadius: 11, backgroundColor: colors.navy },
  reportDownloadText: { color: colors.white, fontSize: 12, fontWeight: '900' },
  leaveToolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  leaveTabBar: { flexDirection: 'row', marginBottom: spacing.md, padding: 4, borderRadius: 14, backgroundColor: '#E7EEF2', borderWidth: 1, borderColor: colors.border },
  leaveTab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10 },
  leaveTabActive: { backgroundColor: colors.navy, shadowColor: '#001F2B', shadowOpacity: 0.14, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  leaveTabText: { color: colors.muted, fontSize: 12, fontWeight: '800' },
  leaveTabTextActive: { color: colors.white },
  leaveCalendar: { marginBottom: spacing.md, padding: spacing.sm, borderRadius: 16, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border },
  leaveCalendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  leaveCalendarDay: { width: '14.2857%', minHeight: 58, marginVertical: 2, padding: 5, alignItems: 'center', justifyContent: 'flex-start', borderRadius: 8, borderWidth: 1, borderColor: '#D5E0E5' },
  leaveDayNumber: { color: colors.navy, fontSize: 13, fontWeight: '900' },
  leaveDayLabel: { marginTop: 3, fontSize: 9, fontWeight: '900' },
  leaveEventLabel: { maxWidth: '100%', marginTop: 2, color: colors.muted, fontSize: 8, textAlign: 'center' },
  leaveBalanceRow: { marginBottom: spacing.md, padding: spacing.sm, borderRadius: 9, backgroundColor: '#E5F2FC' },
  leaveBalanceText: { color: colors.navy, fontSize: 12, fontWeight: '800' },
  leaveHalfRow: { flexDirection: 'row', gap: spacing.sm },
  leaveHalfColumn: { flex: 1 },
  campaignToolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  campaignOrderCard: { marginBottom: spacing.sm, padding: spacing.sm, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  campaignOrderHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  campaignActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  campaignAction: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 14, backgroundColor: '#E5F2FC' },
  campaignActionDisabled: { opacity: 0.45 },
  campaignActionText: { color: colors.blue, fontSize: 10, fontWeight: '900' },
  formHint: { color: colors.muted, fontSize: 11, textAlign: 'center', marginTop: spacing.md },
  detailModalContent: { flexGrow: 1, padding: spacing.lg, backgroundColor: colors.canvas },
  detailModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  expenseHeaderActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  currentMonthButton: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: 16, backgroundColor: '#E5F2FC', borderWidth: 1, borderColor: '#B7D8F2' },
  currentMonthButtonText: { color: colors.blue, fontSize: 10, fontWeight: '900' },
  addExpenseButton: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: 16, backgroundColor: colors.navy },
  addExpenseButtonText: { color: colors.white, fontSize: 11, fontWeight: '900' },
  expenseInput: { minHeight: 46, marginBottom: spacing.md, paddingHorizontal: spacing.md, borderRadius: 11, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border, color: colors.ink, fontSize: 14 },
  expenseRemark: { minHeight: 90, paddingTop: spacing.md, textAlignVertical: 'top' },
  expenseMonthSelected: { marginHorizontal: -spacing.sm, paddingHorizontal: spacing.sm, borderRadius: 10, backgroundColor: '#E5F2FC' },
  reportCalendarPanel: { marginBottom: spacing.md },
  reportCalendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  reportCalendarDay: { width: '14.2857%', minHeight: 52, marginVertical: 2, padding: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: '#D5E0E5' },
  reportCalendarDayEnabled: { backgroundColor: '#F4F7F9' },
  reportCalendarHoliday: { backgroundColor: '#FFE5E5' },
  reportCalendarLeave: { backgroundColor: '#FFF0D9' },
  reportCalendarSunday: { backgroundColor: '#EEF1F4', borderColor: '#CBD5DC' },
  reportCalendarNormal: { backgroundColor: '#E5F2FC', borderColor: '#8FC3E8' },
  reportCalendarZero: { backgroundColor: '#FFF0F0' },
  reportCalendarPositive: { backgroundColor: '#E5F8F0' },
  reportCalendarDaySelected: { backgroundColor: colors.navy },
  reportCalendarCellInner: { alignItems: 'center', justifyContent: 'center' },
  reportCalendarDayNumber: { color: colors.navy, fontSize: 13, fontWeight: '900', textAlign: 'center' },
  reportCalendarCopy: { width: '100%', marginTop: 5 },
  reportCalendarRoute: { width: '100%', color: colors.navy, fontSize: 12, lineHeight: 15, fontWeight: '900', textAlign: 'left' },
  reportCalendarRouteNo: { width: '100%', color: colors.muted, fontSize: 8, lineHeight: 11, textAlign: 'left' },
  reportCalendarAmount: { width: '100%', marginTop: 2, color: colors.blue, fontSize: 11, lineHeight: 14, fontWeight: '900', textAlign: 'left' },
  reportCalendarStatus: { fontSize: 11, lineHeight: 15, fontWeight: '900', textAlign: 'left' },
  reportCalendarHolidayText: { color: '#C62828' },
  reportCalendarLeaveText: { color: '#B86600' },
  reportCalendarSundayText: { color: '#52616B' },
  reportCalendarStatusText: { color: '#C62828' },
  reportCalendarDayTextSelected: { color: colors.white },
  reportCalendarCollapsed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: 12, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border },
  reportDayPanel: { marginTop: spacing.sm, marginBottom: spacing.md, padding: spacing.md, borderRadius: 16, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border },
  choiceModalBackdrop: { flex: 1, justifyContent: 'center', padding: spacing.lg, backgroundColor: 'rgba(10, 27, 38, 0.48)' },
  choiceModalCard: { maxHeight: '78%', borderRadius: 18, overflow: 'hidden', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  choiceModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.navy },
  choiceModalTitle: { color: colors.white, fontSize: 16, fontWeight: '900' },
  choiceModalClose: { color: colors.white, fontSize: 24, lineHeight: 26 },
  choiceModalList: { maxHeight: 420 },
  calendarCollapsed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: 12, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border },
  calendarCollapsedText: { color: colors.navy, fontSize: 13, fontWeight: '800' },
  calendarIconButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: '#DCEAF7' },
  calendarIconText: { color: colors.navy, fontSize: 19, fontWeight: '900' },
  detailView: { marginTop: spacing.sm },
  detailBackButton: { alignSelf: 'flex-start', marginBottom: spacing.sm, paddingVertical: 4, paddingRight: spacing.sm },
  detailBackText: { color: colors.blue, fontSize: 13, fontWeight: '900' },
  page: { paddingBottom: 120 },
  monthSelector: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 62, marginBottom: spacing.md, paddingHorizontal: spacing.sm, borderRadius: 16, backgroundColor: colors.navy },
  monthArrow: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: '#2D9CE5' },
  monthArrowText: { color: colors.white, fontSize: 28, lineHeight: 30 },
  monthSelectorTitle: { color: colors.white, fontSize: 20, fontWeight: '800' },
  monthBar: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md, padding: spacing.sm, borderRadius: 16, backgroundColor: colors.navy },
  monthButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: '#2D9CE5' },
  monthButtonText: { color: colors.white, fontSize: 28, lineHeight: 30 },
  monthCopy: { flex: 1, alignItems: 'center' }, monthTitle: { color: colors.white, fontSize: 20, fontWeight: '800' }, monthStatus: { color: '#B5CDD5', fontSize: 12, marginTop: 2 },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  summaryCard: { flex: 1, minWidth: 120, minHeight: 98, padding: spacing.sm, borderRadius: 14, borderWidth: 1 }, summaryBlue: { backgroundColor: '#E5F2FC', borderColor: '#C8E1F6' }, summaryGreen: { backgroundColor: '#E5F8F0', borderColor: '#C8ECDC' }, summaryPurple: { backgroundColor: '#F0EAFE', borderColor: '#DFD1F7' },
  summaryLabel: { color: colors.ink, fontSize: 12, fontWeight: '700' }, summaryValue: { color: colors.navy, fontSize: 23, fontWeight: '900', marginTop: 7 }, summaryDetail: { color: colors.muted, fontSize: 11, marginTop: 3 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.md },
  addOrderButton: { paddingVertical: 9, paddingHorizontal: spacing.md, borderRadius: 18, backgroundColor: colors.navy }, addOrderButtonText: { color: colors.white, fontSize: 11, fontWeight: '900' },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm }, filterRow: { gap: spacing.xs, paddingBottom: spacing.sm }, filterChip: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, filterChipActive: { backgroundColor: colors.navy, borderColor: colors.navy }, filterChipText: { color: colors.muted, fontSize: 11, fontWeight: '800' }, filterChipTextActive: { color: colors.white }, fieldActionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm, marginBottom: spacing.md }, fieldAction: { flexGrow: 1, flexBasis: '45%', minHeight: 82, padding: spacing.sm, borderRadius: 12, backgroundColor: '#EAF3FD', borderWidth: 1, borderColor: '#C8E1F6' }, fieldActionTitle: { color: colors.navy, fontSize: 12, fontWeight: '900' }, fieldActionText: { color: colors.muted, fontSize: 10, marginTop: 5 }, optionRow: { paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }, optionTitle: { color: colors.navy, fontSize: 14, fontWeight: '900' }, optionDetail: { color: colors.muted, fontSize: 11, marginTop: 4 },
  orderToggle: { alignSelf: 'center', flexDirection: 'row', marginBottom: spacing.md, borderRadius: 18, overflow: 'hidden', backgroundColor: '#F1F4F6', borderWidth: 1, borderColor: '#7B8790' },
  orderToggleItem: { minWidth: 82, paddingVertical: 8, paddingHorizontal: spacing.md, alignItems: 'center' }, orderTogglePob: { backgroundColor: '#D9E9F8' }, orderToggleSob: { backgroundColor: '#E5F8F0' }, orderToggleText: { color: colors.ink, fontSize: 12, fontWeight: '700' }, orderToggleTextActive: { color: colors.navy, fontWeight: '900' },
  calendarPanel: { marginBottom: spacing.sm, padding: spacing.sm, borderRadius: 16, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border },
  weekRow: { flexDirection: 'row', marginBottom: spacing.xs }, weekLabel: { flex: 1, color: colors.muted, fontSize: 11, fontWeight: '800', textAlign: 'center' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' }, calendarDay: { width: '14.2857%', minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 8, marginVertical: 2, borderWidth: 1, borderColor: '#D5E0E5' }, calendarDayEnabled: { backgroundColor: '#E2E9ED' }, calendarDayPob: { backgroundColor: colors.navy }, calendarDaySob: { backgroundColor: '#1E8C78' }, calendarDayText: { color: colors.navy, fontSize: 13, fontWeight: '700' }, calendarDayTextDisabled: { color: '#76909E' }, calendarDayTextSelected: { color: colors.white, fontWeight: '900' }, calendarDot: { width: 5, height: 5, marginTop: 3, borderRadius: 3 }, calendarDotPob: { backgroundColor: '#9BDE48' }, calendarDotSob: { backgroundColor: '#D8F6A6' },
  calendarHint: { color: colors.muted, fontSize: 12, paddingVertical: spacing.md, textAlign: 'center' }, orderListCount: { color: colors.navy, fontSize: 14, fontWeight: '900', marginTop: 3 }, orderListAmount: { color: colors.navy, fontSize: 20, fontWeight: '900' }, orderItemMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 0 }, orderRowTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' }, orderRowAmount: { color: colors.navy, fontSize: 16, fontWeight: '900' }, orderDownloadButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: '#E5F2FC', borderWidth: 1, borderColor: '#B7D8F2' }, orderDownloadText: { color: colors.blue, fontSize: 22, fontWeight: '900' },
  orderListPanel: { marginTop: spacing.sm, marginBottom: spacing.md, padding: spacing.md, borderRadius: 16, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border }, orderListHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: spacing.xs }, orderItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 72, marginTop: spacing.sm, padding: spacing.sm, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, orderIndex: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: '#E1E9ED' }, orderIndexText: { color: colors.navy, fontSize: 14, fontWeight: '900' },
  detailPanel: { marginBottom: spacing.md, padding: spacing.md, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, detailHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.md }, detailHeaderCopy: { flex: 1 }, detailTitle: { color: colors.navy, fontSize: 20, fontWeight: '900' }, detailSubtitle: { color: colors.muted, fontSize: 11, marginTop: 4 }, exportActions: { flexDirection: 'row', gap: spacing.xs }, exportButton: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: 8, backgroundColor: '#E5F2FC', borderWidth: 1, borderColor: '#C8E1F6' }, exportButtonText: { color: colors.blue, fontSize: 10, fontWeight: '900' }, detailHero: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -spacing.md, padding: spacing.md, backgroundColor: colors.navy }, detailOrderId: { color: colors.white, fontSize: 17, fontWeight: '900' }, detailMeta: { color: '#B5CDD5', fontSize: 11, marginTop: 4 }, detailTotal: { color: colors.white, fontSize: 17, fontWeight: '900' }, detailFacts: { display: 'flex', marginBottom: spacing.md, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }, factLabel: { color: colors.muted, fontSize: 10, marginTop: spacing.xs }, factValue: { color: colors.ink, fontSize: 13, fontWeight: '800', marginTop: 2 }, productHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, productRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 62, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }, productIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#EAF1F5' }, productIconText: { color: colors.navy, fontSize: 16 }, drawerOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10, 27, 38, 0.48)' }, drawerBackdrop: { ...StyleSheet.absoluteFillObject }, drawerCard: { maxHeight: '88%', borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: '#F3F6FC', overflow: 'hidden' }, editorDrawerCard: { maxHeight: '82%', borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: '#F3F6FC', overflow: 'hidden' }, drawerHandle: { width: 34, height: 4, alignSelf: 'center', marginTop: 12, marginBottom: 5, borderRadius: 3, backgroundColor: '#3E4650' }, drawerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, paddingVertical: spacing.sm }, drawerHeaderCopy: { flex: 1, paddingRight: spacing.sm }, drawerTitle: { color: colors.navy, fontSize: 18, fontWeight: '900' }, drawerSubtitle: { color: colors.muted, fontSize: 11, marginTop: 3 }, drawerClose: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: '#E2E8F0' }, drawerCloseText: { color: colors.navy, fontSize: 24, lineHeight: 26 }, drawerContent: { padding: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.xl }, drawerLoading: { alignItems: 'center', justifyContent: 'center', minHeight: 180, padding: spacing.xl }, drawerSaveButton: { backgroundColor: colors.navy }, authorizationButton: { alignItems: 'center', marginHorizontal: spacing.md, marginBottom: spacing.md, paddingVertical: 14, borderRadius: 12, backgroundColor: colors.navy }, authorizationButtonText: { color: colors.white, fontSize: 13, fontWeight: '900' }, accordionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }, accordionChevron: { color: colors.navy, fontSize: 22, fontWeight: '900' }, customerList: { marginTop: spacing.sm }, customerListHint: { color: colors.muted, fontSize: 12, paddingVertical: spacing.sm }, customerItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 64, marginTop: spacing.xs, padding: spacing.sm, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, customerAvatar: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#FFF1D9' }, customerAvatarText: { color: '#F39A00', fontSize: 20 }, customerCopy: { flex: 1, minWidth: 0 }, customerName: { color: colors.navy, fontSize: 13, fontWeight: '800' }, customerType: { color: colors.muted, fontSize: 11, marginTop: 3 }, customerBadge: { paddingVertical: 4, paddingHorizontal: 7, borderRadius: 10, fontSize: 10, fontWeight: '900' }, customerBadgeVerified: { color: '#18794E', backgroundColor: '#E5F8F0' }, customerBadgeUnverified: { color: '#B86600', backgroundColor: '#FFF4D6' },
  formSurface: { flex: 1, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 0, backgroundColor: colors.canvas }, formHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, backgroundColor: colors.navy }, formTitle: { color: colors.white, fontSize: 19, fontWeight: '900' }, formSubtitle: { color: '#B5CDD5', fontSize: 11, marginTop: 3 }, formClose: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.14)' }, formCloseText: { color: colors.white, fontSize: 26, lineHeight: 28 }, expenseFormCard: { marginBottom: spacing.md, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.border }, expenseFormHeader: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, backgroundColor: colors.navy }, expenseFormHeaderCopy: { flex: 1, minWidth: 0 }, expenseBackButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' }, expenseBackText: { color: colors.white, fontSize: 29, lineHeight: 31, marginTop: -3 }, expenseCancelButton: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' }, expenseCancelText: { color: colors.white, fontSize: 12, fontWeight: '800' }, formContent: { padding: spacing.md, paddingBottom: spacing.lg }, formCard: { padding: spacing.md, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, formSectionTitle: { color: colors.navy, fontSize: 16, fontWeight: '900', marginBottom: spacing.sm }, formLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', marginBottom: 5 }, choiceWrap: { marginBottom: spacing.md }, choiceButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, borderRadius: 11, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border }, choiceButtonDisabled: { opacity: 0.6 }, choiceText: { flex: 1, color: colors.ink, fontSize: 13, fontWeight: '700' }, choicePlaceholder: { color: colors.muted, fontWeight: '500' }, choiceChevron: { color: colors.blue, fontSize: 18, marginLeft: spacing.sm }, choiceMenu: { marginTop: 4, maxHeight: 180, borderRadius: 11, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, choiceOption: { paddingHorizontal: spacing.md, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border }, choiceOptionText: { color: colors.ink, fontSize: 12 }, choiceEmpty: { color: colors.muted, fontSize: 12, padding: spacing.md }, categoryChips: { gap: spacing.xs, paddingVertical: spacing.md }, categoryChip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, categoryChipActive: { backgroundColor: colors.blue, borderColor: colors.blue }, categoryChipText: { color: colors.muted, fontSize: 11, fontWeight: '800' }, categoryChipTextActive: { color: colors.white }, formProduct: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm, padding: spacing.sm, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, formProductCopy: { flex: 1 }, formProductName: { color: colors.ink, fontSize: 12, fontWeight: '800' }, formProductRate: { color: colors.muted, fontSize: 10, marginTop: 4 }, quantityFields: { flexDirection: 'row', gap: spacing.xs }, quantityInput: { width: 64, height: 40, paddingHorizontal: spacing.sm, borderRadius: 9, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border, color: colors.ink, fontSize: 12, textAlign: 'center' }, formError: { color: '#B42318', fontSize: 12, marginVertical: spacing.sm }, saveButton: { alignItems: 'center', paddingVertical: 13, marginTop: spacing.md, borderRadius: 12, backgroundColor: colors.green }, saveButtonDisabled: { opacity: 0.6 }, saveButtonText: { color: colors.navy, fontSize: 13, fontWeight: '900' },
  panel: { padding: spacing.md, marginBottom: spacing.md, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }, panelTitle: { color: colors.navy, fontSize: 17, fontWeight: '800', marginBottom: spacing.sm }, panelHint: { color: colors.muted, fontSize: 11 },
  tourCalendar: { width: '100%', marginBottom: spacing.md, padding: spacing.md, borderRadius: 18, backgroundColor: colors.white, borderWidth: 2, borderColor: '#B7D8F2' }, tourCalendarCompact: { padding: spacing.sm, borderRadius: 14 }, tourCalendarGrid: { flexDirection: 'row', flexWrap: 'wrap' }, tourCalendarBlank: { width: '14.2857%', minHeight: 124, marginVertical: 3 }, tourCalendarBlankCompact: { minHeight: 52 }, tourCalendarCell: { width: '14.2857%', minHeight: 124, marginVertical: 3, padding: 7, borderRadius: 10, borderWidth: 1, borderColor: '#C6D7E0', backgroundColor: '#F8FAFB' }, tourCalendarCellCompact: { minHeight: 52, padding: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 9 }, tourCalendarCompactToday: { borderWidth: 2, borderColor: '#E04F5F' }, tourCalendarCellHoliday: { backgroundColor: '#FFF0F0', borderColor: '#F4C8C8' }, tourCalendarCellSunday: { backgroundColor: '#EEF1F4', borderColor: '#CBD5DC' }, tourCalendarCellLeave: { backgroundColor: '#FFF4D6', borderColor: '#F0D28A' }, tourCalendarRoute: { backgroundColor: '#E5F2FC', borderColor: '#8FC3E8' }, tourCalendarHoliday: { backgroundColor: '#FFF0F0', borderColor: '#F4C8C8' }, tourCalendarDayBase: { color: colors.navy, fontSize: 14, fontWeight: '900' }, tourCalendarLabel: { marginTop: 5, color: colors.navy, fontSize: 10, lineHeight: 13, fontWeight: '900' }, tourCalendarMeta: { marginTop: 3, color: colors.muted, fontSize: 9, lineHeight: 12 }, tourCalendarCount: { marginTop: 4, color: colors.blue, fontSize: 9, fontWeight: '900' }, tourCalendarHolidayText: { color: '#C62828' }, tourCalendarSundayText: { color: '#52616B' }, tourCalendarLeaveText: { color: '#A15C00' }, tourCalendarOpen: { marginTop: 10, color: colors.muted, fontSize: 10, fontWeight: '800' }, tourLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }, legendItem: { color: colors.blue, fontSize: 10, fontWeight: '800' }, legendHoliday: { color: '#C62828', fontSize: 10, fontWeight: '800' }, legendSunday: { color: '#52616B', fontSize: 10, fontWeight: '800' }, legendLeave: { color: '#A15C00', fontSize: 10, fontWeight: '800' }, legendOpen: { color: colors.muted, fontSize: 10, fontWeight: '800' }, tourCountRow: { display: 'none' }, tourDaySummary: { display: 'none' }, tourDaySummaryTitle: { display: 'none' }, tourDaySummaryText: { display: 'none' },
  pobCalendar: { borderColor: '#B7D8F2' }, pobCalendarCell: { justifyContent: 'flex-start' }, pobCalendarCellPob: { backgroundColor: '#E5F2FC', borderColor: '#8FC3E8' }, pobCalendarCellSob: { backgroundColor: '#E5F8F0', borderColor: '#9AD8BD' }, pobCalendarCellSelected: { borderWidth: 2, borderColor: colors.navy }, pobCalendarTileBody: { flex: 1, width: '100%', padding: 7 }, pobCalendarDay: { alignSelf: 'flex-start' }, pobCalendarContent: { width: '100%', marginTop: 4, padding: 4, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.72)' }, pobCalendarCount: { color: colors.navy, fontSize: 9, fontWeight: '900' }, pobCalendarAmount: { marginTop: 2, color: colors.blue, fontSize: 9, fontWeight: '900' }, pobCalendarEmpty: { marginTop: 7, color: '#8797A0', fontSize: 8, fontWeight: '700' }, pobCalendarDownloadButton: { position: 'absolute', top: 4, right: 4, width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: '#B7D8F2' }, pobCalendarDownloadText: { color: colors.blue, fontSize: 16, fontWeight: '900' }, pobCalendarLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 58, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }, legacyCustomerRow: { paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border }, addCustomerButton: { alignItems: 'center', paddingVertical: 12, marginBottom: spacing.md, borderRadius: 11, backgroundColor: colors.blue }, addCustomerButtonText: { color: colors.white, fontSize: 13, fontWeight: '900' }, rowMain: { flex: 1, minWidth: 0 }, rowTitle: { color: colors.ink, fontSize: 13, fontWeight: '800' }, rowDetail: { color: colors.muted, fontSize: 10, marginTop: 3 }, rowStatus: { color: colors.green, fontSize: 10, fontWeight: '800' }, amount: { color: colors.navy, fontSize: 12, fontWeight: '900' }, amountStack: { alignItems: 'flex-end' },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 60, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }, dayBadge: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#EAF3FD' }, dayNumber: { color: colors.navy, fontSize: 13, fontWeight: '900' },
  iconCircle: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: colors.blue }, iconText: { color: colors.white, fontWeight: '900' },
  typePill: { width: 42, paddingVertical: 5, alignItems: 'center', borderRadius: 9 }, pobPill: { backgroundColor: '#E5F2FC' }, sobPill: { backgroundColor: '#F0EAFE' }, typePillText: { color: colors.navy, fontSize: 10, fontWeight: '900' },
  dayGroup: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm, marginTop: spacing.sm }, emptyPanel: { padding: spacing.xl, alignItems: 'center', backgroundColor: colors.white, borderRadius: 16 }, emptyText: { color: colors.muted, fontSize: 12, paddingVertical: spacing.sm },
  state: { alignItems: 'center', padding: spacing.xl, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, stateText: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: spacing.sm }, errorTitle: { color: colors.ink, fontWeight: '800' }, retry: { marginTop: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: 9, backgroundColor: colors.blue }, retryText: { color: colors.white, fontWeight: '800' }, closeText: { color: colors.blue, fontSize: 11, fontWeight: '800' }, tourPlanHint: { marginBottom: spacing.md, padding: spacing.sm, borderRadius: 12, backgroundColor: '#EAF5FF' }, tourPlanHintText: { color: colors.navy, fontSize: 11 }, readOnlyInput: { opacity: 0.7 }, detailCallout: { marginBottom: spacing.md, padding: spacing.md, borderRadius: 16, backgroundColor: colors.navy }, detailCalloutEyebrow: { color: '#9BDE48', fontSize: 11, fontWeight: '900', textTransform: 'uppercase' }, detailCalloutTitle: { color: colors.white, fontSize: 22, fontWeight: '900', marginTop: 5 }, detailCalloutMeta: { color: '#B5CDD5', fontSize: 12, marginTop: 5 }, detailFact: { marginBottom: spacing.sm, padding: spacing.md, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, detailFactLabel: { color: colors.muted, fontSize: 11, fontWeight: '800' }, detailFactValue: { color: colors.ink, fontSize: 15, fontWeight: '800', marginTop: 5 }, detailFactSub: { color: colors.blue, fontSize: 12, fontWeight: '800', marginTop: 4 }, tourCalendarContent: { marginTop: 5, padding: 4, borderRadius: 8 }, tourCalendarFieldWork: { backgroundColor: '#E5F2FC' }, tourCalendarMeeting: { backgroundColor: '#FFF4D6' }, tourCalendarLeave: { backgroundColor: '#F0EAFE' }, tourCalendarSunday: { backgroundColor: '#EEF1F4' }, tourCalendarToday: { borderWidth: 2, borderColor: '#E04F5F' }, tourCalendarDay: { width: 30, height: 30, paddingTop: 5, alignSelf: 'flex-start', borderRadius: 15, backgroundColor: colors.white, color: colors.navy, fontSize: 14, fontWeight: '900', textAlign: 'center', textDecorationLine: 'none' },
});

styles.drawerSaveButtonText = { color: colors.white, fontSize: 13, fontWeight: '900' };
styles.aspQuantitySelector = { flexDirection: 'row', gap: 4, alignItems: 'center' };
styles.aspQuantityOption = { minWidth: 36, height: 36, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, borderRadius: 9, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border };
styles.aspQuantityOptionSelected = { backgroundColor: colors.blue, borderColor: colors.blue };
styles.aspQuantityOptionText = { color: colors.muted, fontSize: 11, fontWeight: '800' };
styles.aspQuantityOptionTextSelected = { color: colors.white };
styles.fieldActionActive = { backgroundColor: '#EAF3FD', borderColor: colors.blue };
styles.fieldActivityActions = { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 7 };
styles.fieldActivityChip = { paddingVertical: 4, paddingHorizontal: 9, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: '#F1B84B' };
styles.fieldActivityChipText = { color: colors.blue, fontSize: 10, fontWeight: '800' };
styles.fieldActivityChipComplete = { backgroundColor: '#E5F8F0', borderColor: '#22B59D' };
styles.fieldActivityChipTextComplete = { color: '#18794E' };
styles.fieldActivityDelete = { paddingVertical: 4, paddingHorizontal: 7, borderRadius: 12, backgroundColor: '#FFF0F0', borderWidth: 1, borderColor: '#F2B8B5' };
styles.fieldActivityDeleteText = { color: '#C62828', fontSize: 10, fontWeight: '800' };
styles.activityCategory = { marginBottom: spacing.sm, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border };
styles.activityCategoryHeader = { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, backgroundColor: '#DCEBFF' };
styles.activityCategoryTitle = { color: colors.navy, fontSize: 13, fontWeight: '900' };
styles.activityCategoryChevron = { color: colors.blue, fontSize: 18, fontWeight: '900' };
styles.categoryChipDisabled = { opacity: 0.45 };
styles.categoryChipTextDisabled = { color: colors.muted };
styles.summaryTable = { overflow: 'hidden', borderRadius: 10, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border };
styles.summaryTableHeader = { flexDirection: 'row', backgroundColor: '#EAF3FD', borderBottomWidth: 1, borderBottomColor: colors.border };
styles.summaryTableRow = { flexDirection: 'row', minHeight: 46, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.border };
styles.summaryTableCell = { paddingHorizontal: spacing.sm, color: colors.ink, fontSize: 12 };
styles.summaryIndexCell = { width: 42, textAlign: 'center' };
styles.summaryCustomerCell = { flex: 1, fontWeight: '700' };
styles.summaryPobCell = { width: 92, textAlign: 'right', fontWeight: '800' };
styles.activityProductRow = { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border };
styles.activityProductCopy = { flex: 1, minWidth: 0 };
styles.activityProductSelect = { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#E4E7E9' };
styles.activityProductSelectActive = { backgroundColor: colors.green };
styles.activityProductSelectDisabled = { opacity: 0.55 };
styles.activityProductSelectText = { color: colors.white, fontSize: 16, fontWeight: '900' };
styles.nonReportingActionGrid = { gap: spacing.sm, marginTop: spacing.md };
styles.nonReportingAction = { padding: spacing.md, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border };
