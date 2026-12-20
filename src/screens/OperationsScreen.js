import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TextInput as NativeTextInput, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { recordGpsEvent } from '../services/gpsService';
import AppHeader from '../components/AppHeader';
import { authService } from '../services/authService';
import { colors, spacing } from '../theme';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';

function TextInput({ submitBehavior, ...props }) {
  return <NativeTextInput {...props} blurOnSubmit={submitBehavior === 'blur' ? true : props.blurOnSubmit} />;
}

const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const monthLabel = (date) => date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const list = (value) => Array.isArray(value) ? value : [];
const number = (value) => Number(value || 0);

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
  useEffect(() => {
    if (dayPlans) void recordGpsEvent('day_plan_view', user);
  }, [dayPlans, user]);
  const [date, setDate] = useState(new Date()); const [data, setData] = useState(null); const [options, setOptions] = useState(null); const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [error, setError] = useState(''); const [remarks, setRemarks] = useState(''); const [townId, setTownId] = useState(null); const [routeModal, setRouteModal] = useState(null);
  const load = useCallback(async (target = date) => { setLoading(true); setError(''); try { const [planData, optionData] = await Promise.all([authService.getDayPlan(dateString(target)), authService.getDayPlanOptions(dateString(target))]); setData(planData || {}); setOptions(optionData || {}); const plan = planData?.day_plan || {}; setRemarks(plan.remarks || ''); setTownId(plan.start_town_id ?? optionData?.base_town_id ?? null); } catch (requestError) { setError(requestError.message || 'Unable to load field work.'); } finally { setLoading(false); } }, [date]);
  useEffect(() => { const timer = setTimeout(() => load(), 0); return () => clearTimeout(timer); }, [load]);
  const plan = data?.day_plan || null; const routes = list(data?.routes); const listed = list(data?.listed_customers); const unlisted = list(data?.unlisted_customers); const canEdit = !plan || plan.can_edit !== false; const towns = list(options?.options?.start_towns || options?.start_towns);
  const openChecklist = (checklist) => {
    setRouteModal(checklist);
    void recordGpsEvent('day_plan_checklist', user);
  };
  const saveDraft = async () => { if (!remarks.trim()) { setError('Remarks are required.'); return; } if (towns.length && townId == null) { setError('Select a start town.'); return; } setSaving(true); setError(''); try { await authService.saveDayPlanDraft({ date: dateString(date), remarks: remarks.trim(), ...(townId != null ? { start_town_id: townId } : {}) }); await load(); } catch (requestError) { setError(requestError.message || 'Unable to save day plan.'); } finally { setSaving(false); } };
  const submit = async () => { if (!plan?.day_plan_id) return; setSaving(true); try { await authService.submitDayPlan(plan.day_plan_id); void recordGpsEvent('field_work', user); await load(); } catch (requestError) { setError(requestError.message || 'Unable to submit day plan.'); } finally { setSaving(false); } };
  return <ModuleShell title={dayPlans ? "Day Plans" : "Field Work"} subtitle="Build and submit today's field activity plan."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}><MonthBar date={date} onMove={(amount) => setDate((current) => new Date(current.getFullYear(), current.getMonth(), current.getDate() + amount))} status={plan?.status || 'New day plan'} /><StateView loading={loading && !data} error={error} onRetry={() => load()}>{data ? <><View style={styles.panel}><Text style={styles.panelTitle}>Day plan · {dateString(date)}</Text>{plan ? <Text style={[styles.rowStatus, { color: statusTone(plan.status) }]}>{plan.status || 'Draft'}{canEdit ? ' · Editable' : ' · Locked'}</Text> : <Text style={styles.panelHint}>No day plan created yet</Text>}<Text style={styles.formLabel}>Start town</Text><ChoiceList value={townId} placeholder="Select start town" options={towns.map((item) => ({ id: item.town_id ?? item.id, name: item.town || item.name || item.label }))} onSelect={setTownId} disabled={!canEdit || saving} /><Text style={styles.formLabel}>Remarks</Text><TextInput value={remarks} onChangeText={setRemarks} editable={canEdit && !saving} multiline numberOfLines={3} placeholder="Enter remarks" placeholderTextColor={colors.muted} style={[styles.expenseInput, styles.expenseRemark]} /><Pressable disabled={!canEdit || saving} onPress={saveDraft} style={[styles.saveButton, (!canEdit || saving) && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Saving...' : 'Save day plan'}</Text></Pressable></View>{plan ? <View style={styles.panel}><Text style={styles.panelTitle}>Field work actions</Text><View style={styles.fieldActionGrid}><Pressable disabled={!canEdit || !data.planned_route_id} onPress={() => openChecklist({ routeId: data.planned_route_id, title: 'Planned route customers' })} style={styles.fieldAction}><Text style={styles.fieldActionTitle}>Listed Customer</Text><Text style={styles.fieldActionText}>Add customers from planned route</Text></Pressable><Pressable disabled={!canEdit} onPress={() => openChecklist({ routeId: routes[0]?.route_id, title: 'Route customers', routes })} style={styles.fieldAction}><Text style={styles.fieldActionTitle}>Other Route</Text><Text style={styles.fieldActionText}>Choose another route</Text></Pressable><Pressable disabled={!canEdit} onPress={() => openChecklist({ routeId: null, title: 'Unlisted customers', customers: unlisted })} style={styles.fieldAction}><Text style={styles.fieldActionTitle}>Unlisted Customer</Text><Text style={styles.fieldActionText}>Review customers not on a route</Text></Pressable><Pressable onPress={submit} disabled={saving || !canEdit} style={styles.fieldAction}><Text style={styles.fieldActionTitle}>Summary & Submit</Text><Text style={styles.fieldActionText}>{listed.length + unlisted.length} customers · submit plan</Text></Pressable></View><View style={styles.panelHeader}><Text style={styles.panelTitle}>Customers</Text><Text style={styles.panelHint}>{listed.length + unlisted.length} listed</Text></View>{listed.concat(unlisted).map((customer, index) => <View key={(customer.customer_id || customer.id || index) + '-' + index} style={styles.listRow}><View style={styles.iconCircle}><Text style={styles.iconText}>C</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{customer.name || customer.customer_name || 'Customer'}</Text><Text style={styles.rowDetail}>{customer.customer_type || customer.type || 'Customer'}</Text></View><Text style={styles.rowStatus}>{customer.route_id ? 'Route ' + customer.route_id : 'Unlisted'}</Text></View>)}</View> : null}</> : null}</StateView></ScrollView><FieldWorkRouteModal visible={Boolean(routeModal)} routeId={routeModal?.routeId} routes={routeModal?.routes || routes} dayPlanId={plan?.day_plan_id} title={routeModal?.title} initialCustomers={routeModal?.customers} onClose={() => setRouteModal(null)} /></ModuleShell>;
}

function FieldWorkRouteModal({ visible, routeId, routes, dayPlanId, title, initialCustomers, onClose }) {
  const [selectedRoute, setSelectedRoute] = useState(routeId); const [customers, setCustomers] = useState(initialCustomers || []); const [loading, setLoading] = useState(false); const [error, setError] = useState('');
  useEffect(() => { const timer = setTimeout(() => { setSelectedRoute(routeId); setCustomers(initialCustomers || []); }, 0); return () => clearTimeout(timer); }, [routeId, initialCustomers]);
  useEffect(() => { if (!visible || !selectedRoute || !dayPlanId) return undefined; let active = true; const timer = setTimeout(() => { setLoading(true); setError(''); }, 0); authService.getDayPlanRouteCustomers(dayPlanId, selectedRoute).then((response) => { if (active) setCustomers(list(response?.customers || response?.listed_customers)); }).catch((requestError) => { if (active) setError(requestError.message || 'Unable to load customers.'); }).finally(() => active && setLoading(false)); return () => { active = false; clearTimeout(timer); }; }, [dayPlanId, selectedRoute, visible]);
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><View style={styles.formSurface}><View style={styles.formHeader}><View><Text style={styles.formTitle}>{title || 'Customers'}</Text><Text style={styles.formSubtitle}>Review customers for this day plan</Text></View><Pressable onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>×</Text></Pressable></View><ScrollView contentContainerStyle={styles.formContent}>{routes.length && !initialCustomers ? <ChoiceList label="Route" value={selectedRoute} placeholder="Select route" options={routes.map((item) => ({ id: item.route_id ?? item.id, name: (item.route_id ?? item.id) + ' · ' + (item.town || item.name || '') }))} onSelect={setSelectedRoute} /> : null}{loading ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading customers...</Text></View> : error ? <Text style={styles.formError}>{error}</Text> : customers.length ? customers.map((customer, index) => <View key={(customer.customer_id || customer.id || index) + '-' + index} style={styles.listRow}><View style={styles.rowMain}><Text style={styles.rowTitle}>{customer.name || customer.customer_name || 'Customer'}</Text><Text style={styles.rowDetail}>{customer.customer_type || customer.type || 'Customer'}</Text></View><Text style={styles.rowStatus}>{customer.verified ? 'Verified' : 'Pending'}</Text></View>) : <Text style={styles.emptyText}>No customers found.</Text>}</ScrollView></View></Modal>;
}

export function NonFieldActivityScreen() {
  const [data, setData] = useState(null); const [options, setOptions] = useState(null); const [filter, setFilter] = useState('All'); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [formVisible, setFormVisible] = useState(false); const [editing, setEditing] = useState(null);
  const load = useCallback(async () => { setLoading(true); setError(''); try { const [activities, activityOptions] = await Promise.all([authService.getNonFieldActivities(), authService.getNonFieldActivityOptions()]); setData(activities || {}); setOptions(activityOptions || {}); } catch (requestError) { setError(requestError.message || 'Unable to load non-field activities.'); } finally { setLoading(false); } }, []);
  useEffect(() => { const timer = setTimeout(() => load(), 0); return () => clearTimeout(timer); }, [load]);
  const activities = list(data?.activities); const visible = activities.filter((item) => filter === 'All' || String(item.status || '').toLowerCase() === filter.toLowerCase()); const pending = activities.filter((item) => String(item.status_code || item.statusCode).toUpperCase() === 'T').length; const confirmed = activities.filter((item) => String(item.status_code || item.statusCode).toUpperCase() === 'A').length;
  return <ModuleShell title="Non-field Activity" subtitle="Submit and review non-field work."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><StateView loading={loading && !data} error={error} onRetry={load}>{data ? <><View style={styles.summaryRow}><SummaryCard label="Submissions" value={activities.length} detail="Last 3 months" /><SummaryCard label="Pending" value={pending} detail="Awaiting approval" tone="green" /><SummaryCard label="Confirmed" value={confirmed} detail="Approved activities" tone="purple" /></View><View style={styles.toolbar}><Text style={styles.panelTitle}>Activity history</Text><Pressable onPress={() => { setEditing(null); setFormVisible(true); }} style={styles.addOrderButton}><Text style={styles.addOrderButtonText}>+ New activity</Text></Pressable></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>{['All', 'Pending', 'Confirmed', 'Rejected'].map((item) => <Pressable key={item} onPress={() => setFilter(item)} style={[styles.filterChip, filter === item && styles.filterChipActive]}><Text style={[styles.filterChipText, filter === item && styles.filterChipTextActive]}>{item}</Text></Pressable>)}</ScrollView><View style={styles.panel}>{visible.length ? visible.map((activity, index) => <Pressable key={(activity.id || activity.activity_id || index) + '-' + index} onPress={() => { if (String(activity.status_code || activity.statusCode).toUpperCase() === 'X') { setEditing(activity); setFormVisible(true); } }} style={styles.listRow}><View style={styles.iconCircle}><Text style={styles.iconText}>N</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{activity.activity || activity.activity_description || activity.activity_type || 'Non-field activity'}</Text><Text style={styles.rowDetail}>{displayOrderDate(activity.date || activity.activity_date)}{activity.remarks ? ' · ' + activity.remarks : ''}</Text></View><Text style={[styles.rowStatus, { color: statusTone(activity.status) }]}>{activity.status || 'Pending'}</Text></Pressable>) : <Text style={styles.emptyText}>No activities match this status.</Text>}</View></> : null}</StateView></ScrollView><NonFieldActivityForm visible={formVisible} record={editing} options={options} onClose={() => setFormVisible(false)} onSaved={() => { setFormVisible(false); load(); }} /></ModuleShell>;
}

function NonFieldActivityForm({ visible, record, options, onClose, onSaved }) {
  const { user } = useAuth();
  const [date, setDate] = useState(dateString(new Date())); const [activityType, setActivityType] = useState(null); const [remarks, setRemarks] = useState(''); const [saving, setSaving] = useState(false); const [error, setError] = useState(''); const activityOptions = list(options?.activities).map((item) => ({ id: item.code || item.activity_type || item.id, name: item.description || item.activity || item.name || item.code || item.activity_type }));
  useEffect(() => { if (!visible) return undefined; const timer = setTimeout(() => { setDate(record?.date || record?.activity_date || dateString(new Date())); setActivityType(record?.activity_type || record?.activityType || null); setRemarks(record?.remarks || ''); setError(''); }, 0); return () => clearTimeout(timer); }, [record, visible]);
  const save = async () => { if (!activityType) { setError('Select an activity type.'); return; } if (!remarks.trim()) { setError('Enter remarks.'); return; } setSaving(true); setError(''); try { await authService.saveNonFieldActivity({ date, activity_type: activityType, remarks: remarks.trim(), ...(record?.id || record?.activity_id ? { activity_id: record.id || record.activity_id } : {}) }); void recordGpsEvent('non_field_work', user); onSaved(); } catch (requestError) { setError(requestError.message || 'Unable to submit activity.'); } finally { setSaving(false); } };
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><View style={styles.formSurface}><View style={styles.formHeader}><View><Text style={styles.formTitle}>{record ? 'Resubmit activity' : 'New activity'}</Text><Text style={styles.formSubtitle}>Submit for manager authorisation</Text></View><Pressable onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>×</Text></Pressable></View><ScrollView contentContainerStyle={styles.formContent}><View style={styles.formCard}><Text style={styles.formLabel}>Date</Text><TextInput value={date} editable={false} style={[styles.expenseInput, styles.readOnlyInput]} /><ChoiceList label="Activity type" value={activityType} placeholder="Select activity" options={activityOptions} onSelect={setActivityType} disabled={saving} /><Text style={styles.formLabel}>Remarks</Text><TextInput value={remarks} onChangeText={setRemarks} maxLength={500} multiline numberOfLines={4} placeholder="Enter remarks" placeholderTextColor={colors.muted} style={[styles.expenseInput, styles.expenseRemark]} />{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving} onPress={save} style={[styles.saveButton, saving && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Submitting...' : 'Save and send for authorisation'}</Text></Pressable></View></ScrollView></View></Modal>;
}

export function NonReportingScreen() {
  const [date] = useState(new Date()); const [remarks, setRemarks] = useState(''); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const submit = async () => { if (!remarks.trim()) { setError('Please enter a remark.'); return; } setSaving(true); setError(''); try { await authService.saveDayPlanOpenRequest({ date: dateString(date), remarks: remarks.trim() }); Alert.alert('Request submitted', 'Your delayed reporting request was submitted.'); setRemarks(''); } catch (requestError) { setError(requestError.message || 'Unable to submit reporting request.'); } finally { setSaving(false); } };
  return <ModuleShell title="Non-Reporting" subtitle="Choose how to report the selected date."><ScrollView contentContainerStyle={styles.page}><View style={styles.panel}><Text style={styles.panelTitle}>Reporting date</Text><Text style={styles.rowTitle}>{displayOrderDate(dateString(date))}</Text><Text style={styles.rowDetail}>Select one of the available options below.</Text></View><View style={styles.panel}><Pressable onPress={() => Alert.alert('Leave', 'Leave requests are handled in the Leave portal.')} style={styles.optionRow}><Text style={styles.optionTitle}>Leave</Text><Text style={styles.optionDetail}>Open the leave portal to submit a request</Text></Pressable><Pressable onPress={() => Alert.alert('Non-field work', 'Open Non-field Activity from the dashboard to submit work.')} style={styles.optionRow}><Text style={styles.optionTitle}>Non-field Work</Text><Text style={styles.optionDetail}>Submit an approved non-field activity</Text></Pressable><Text style={styles.formLabel}>Delayed reporting remark</Text><TextInput value={remarks} onChangeText={setRemarks} maxLength={500} multiline numberOfLines={4} placeholder="Enter a remark" placeholderTextColor={colors.muted} style={[styles.expenseInput, styles.expenseRemark]} />{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving} onPress={submit} style={[styles.saveButton, saving && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Submitting...' : 'Save and send for authorisation'}</Text></Pressable></View></ScrollView></ModuleShell>;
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
  const dailyRows = list(daily?.details || daily?.orders || daily?.data?.details || daily?.data?.orders);

  return <ModuleShell title="Monthly Reports" subtitle="Review daily activity and POB/SOB performance."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}><MonthBar date={date} onMove={(amount) => setDate((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1))} status={data?.label} /><StateView loading={loading && !data} error={error} onRetry={() => load()}>{data ? <>
    <View style={styles.summaryRow}><SummaryCard label="POB total" value={money(pob)} detail="Monthly total" /><SummaryCard label="SOB total" value={money(sob)} detail="Monthly total" tone="green" /><SummaryCard label="Active days" value={days.length} detail="Reported days" tone="purple" /></View>
    {calendarOpen ? <ReportCalendar compact={compactCalendar} date={date} days={days} selectedDate={selectedDate} onSelectDate={openDay} /> : <View style={styles.reportCalendarCollapsed}><View><Text style={styles.calendarCollapsedText}>{selectedDate ? displayOrderDate(selectedDate) : formatCalendarMonth(date)}</Text><Text style={styles.panelHint}>{selectedDay ? reportRouteName(selectedDay) : 'Daily report'}</Text></View><Pressable accessibilityLabel="Show report calendar" onPress={() => setCalendarOpen(true)} style={styles.calendarIconButton}><Text style={styles.calendarIconText}>{'\u25A6'}</Text></Pressable></View>}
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

function LeaveCalendar({ month, requests, events, onDayPress }) {
  const requestFor = (key) => requests.find((item) => { const from = orderDateKey(item.from || item.from_date); const to = orderDateKey(item.to || item.to_date); return from && to && key >= from && key <= to; });
  const eventFor = (key) => events.filter((item) => orderDateKey(item.date || item.day) === key);
  return <View style={styles.leaveCalendar}><View style={styles.monthSelector}><Pressable accessibilityLabel="Previous leave month" onPress={() => onDayPress(null, -1)} style={styles.monthArrow}><Text style={styles.monthArrowText}>{'\u2039'}</Text></Pressable><Text style={styles.monthSelectorTitle}>{formatCalendarMonth(month)}</Text><Pressable accessibilityLabel="Next leave month" onPress={() => onDayPress(null, 1)} style={styles.monthArrow}><Text style={styles.monthArrowText}>{'\u203A'}</Text></Pressable></View><View style={styles.weekRow}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, index) => <Text key={`${label}-${index}`} style={styles.weekLabel}>{label}</Text>)}</View><View style={styles.leaveCalendarGrid}>{calendarCells(month).map((day, index) => { const key = day ? `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}` : `empty-${index}`; const request = requestFor(key); const dayEvents = day ? eventFor(key) : []; return <Pressable key={key} disabled={!day} onPress={() => day && onDayPress(new Date(month.getFullYear(), month.getMonth(), day))} style={[styles.leaveCalendarDay, request && { backgroundColor: `${leaveStatusColor(request.status)}22` }]}>{day ? <><Text style={styles.leaveDayNumber}>{String(day).padStart(2, '0')}</Text>{request ? <Text style={[styles.leaveDayLabel, { color: leaveStatusColor(request.status) }]}>{request.code || 'Leave'}</Text> : null}{dayEvents.slice(0, 1).map((event, eventIndex) => <Text key={`${key}-${eventIndex}`} style={styles.leaveEventLabel} numberOfLines={1}>{event.title || event.type || 'Event'}</Text>)}</> : null}</Pressable>; })}</View></View>;
}

function leaveDateOptions() {
  const today = new Date();
  return Array.from({ length: 396 }, (_, index) => { const value = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30 + index); return { id: dateString(value), name: value.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) }; });
}

function LeaveFormModal({ visible, initialDate, balances, requests, codes, onClose, onSaved }) {
  const dates = useMemo(() => leaveDateOptions(), []);
  const [code, setCode] = useState(null); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [starts, setStarts] = useState('Beginning Of The Day'); const [ends, setEnds] = useState('End Of The Day'); const [reason, setReason] = useState(''); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  useEffect(() => { if (!visible) return undefined; const request = setTimeout(() => { const initial = initialDate ? dateString(initialDate) : dates.find((item) => item.id === dateString(new Date()))?.id || dates[30]?.id; setCode(null); setFrom(initial); setTo(initial); setStarts('Beginning Of The Day'); setEnds('End Of The Day'); setReason(''); setError(''); }, 0); return () => clearTimeout(request); }, [dates, initialDate, visible]);
  const selectedBalance = balances.find((item) => String(item.code || item.leave_code).toUpperCase() === String(code || '').toUpperCase());
  const dayCount = () => { if (!from || !to) return 0; const start = new Date(`${from}T00:00:00`); const finish = new Date(`${to}T00:00:00`); const days = Math.floor((finish - start) / 86400000) + 1; return (starts === 'Second Half' && ends === 'End Of The Day') || (starts === 'Beginning Of The Day' && ends === 'First Half') ? days - 0.5 : days; };
  const save = async () => { const days = dayCount(); const normalizedCode = String(code || '').toUpperCase(); const overlap = requests.some((item) => String(item.status || '').toLowerCase() !== 'rejected' && from <= orderDateKey(item.to || item.to_date) && to >= orderDateKey(item.from || item.from_date)); if (!normalizedCode) { setError('Please select a leave type.'); return; } if (!from || !to || to < from || days <= 0) { setError('Select a valid leave period.'); return; } if (!reason.trim()) { setError('Please enter a reason.'); return; } if (reason.trim().length > 100) { setError('Reason must be 100 characters or less.'); return; } if (overlap) { setError('Leave already exists for the selected period.'); return; } if (normalizedCode !== 'LWP' && (!selectedBalance || days > Number(selectedBalance.available ?? selectedBalance.balance ?? 0) - Number(selectedBalance.unapproved || 0))) { setError('Insufficient leave balance.'); return; } if (normalizedCode === 'PL' && days < 3) { setError('Planned leave must be at least 3 days.'); return; } if (normalizedCode === 'CL' && days > 2) { setError('Casual leave cannot be more than two days.'); return; } if (normalizedCode === 'OL' && days !== 1) { setError('Optional leave must be one day.'); return; } setSaving(true); setError(''); try { await authService.saveLeave({ leave_code: normalizedCode, from_date: from, to_date: to, leave_starts: starts === 'Beginning Of The Day' ? 'B' : 'M', leave_ends: ends === 'End Of The Day' ? 'E' : 'M', days, reason: reason.trim() }); onSaved(); } catch (requestError) { setError(requestError.message || 'Unable to submit leave.'); } finally { setSaving(false); } };
  const codeOptions = codes.map((item) => ({ id: item.code || item.leave_code, name: `${item.code || item.leave_code} - ${item.label || item.name || item.description || ''}` }));
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><View style={styles.formSurface}><View style={styles.formHeader}><View><Text style={styles.formTitle}>Apply for Leave</Text><Text style={styles.formSubtitle}>Submit leave for approval</Text></View><Pressable accessibilityLabel="Close leave form" onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>{'\u00D7'}</Text></Pressable></View><ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled"><View style={styles.formCard}><Text style={styles.formSectionTitle}>Leave details</Text><ChoiceList label="Leave type" value={code} placeholder="Select leave type" options={codeOptions} onSelect={setCode} disabled={saving} />{selectedBalance ? <View style={styles.leaveBalanceRow}><Text style={styles.leaveBalanceText}>Available: {number(selectedBalance.available ?? selectedBalance.balance)} | Pending: {number(selectedBalance.unapproved)}</Text></View> : null}<ChoiceList label="Leave from date" value={from} placeholder="Select start date" options={dates} onSelect={(value) => { setFrom(value); if (to && to < value) setTo(value); }} disabled={saving} /><ChoiceList label="Leave to date" value={to} placeholder="Select end date" options={dates.filter((item) => !from || item.id >= from)} onSelect={setTo} disabled={saving} /><View style={styles.leaveHalfRow}><View style={styles.leaveHalfColumn}><Text style={styles.formLabel}>Leave starts</Text><ChoiceList value={starts} placeholder="Start" options={['Beginning Of The Day', 'Second Half'].map((item) => ({ id: item, name: item }))} onSelect={setStarts} disabled={saving} /></View><View style={styles.leaveHalfColumn}><Text style={styles.formLabel}>Leave ends</Text><ChoiceList value={ends} placeholder="End" options={['End Of The Day', 'First Half'].map((item) => ({ id: item, name: item }))} onSelect={setEnds} disabled={saving} /></View></View><Text style={styles.formLabel}>Number of days</Text><TextInput editable={false} value={String(dayCount())} style={[styles.expenseInput, styles.readOnlyInput]} /><Text style={styles.formLabel}>Reason / remarks</Text><TextInput value={reason} onChangeText={setReason} multiline numberOfLines={4} placeholder="Enter reason" placeholderTextColor={colors.muted} style={[styles.expenseInput, styles.expenseRemark]} />{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving} onPress={save} style={[styles.saveButton, saving && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Submitting...' : 'Submit for approval'}</Text></Pressable></View></ScrollView></View></Modal>;
}

export function LeaveScreen() {
  const [month, setMonth] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); const [data, setData] = useState(null); const [options, setOptions] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [formVisible, setFormVisible] = useState(false); const [initialDate, setInitialDate] = useState(null);
  const load = useCallback(async (target = month) => { setLoading(true); setError(''); try { const [leaveData, leaveOptions] = await Promise.all([authService.getLeaves(monthKey(target)), authService.getLeaveOptions()]); setData(leaveData || {}); setOptions(leaveOptions || {}); } catch (requestError) { setError(requestError.message || 'Unable to load leave information.'); } finally { setLoading(false); } }, [month]);
  useEffect(() => { const request = setTimeout(() => load(), 0); return () => clearTimeout(request); }, [load]);
  const balances = list(data?.balances || data?.leave_balances); const requests = list(data?.requests || data?.leaves); const events = list(data?.calendar || data?.events); const codes = list(options?.codes || options?.leave_codes);
  return <ModuleShell title="Leave" subtitle="Review balances, calendar events, and leave requests."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}><StateView loading={loading && !data} error={error} onRetry={() => load()}>{data ? <><View style={styles.summaryRow}>{balances.slice(0, 3).map((balance, index) => <SummaryCard key={`${balance.code || index}-${index}`} label={balance.label || balance.code || 'Leave'} value={number(balance.available ?? balance.balance)} detail={`${number(balance.unapproved)} pending`} tone={index === 1 ? 'green' : index === 2 ? 'purple' : 'blue'} />)}</View><View style={styles.leaveToolbar}><Text style={styles.panelTitle}>Leave calendar</Text><Pressable accessibilityRole="button" onPress={() => { setInitialDate(null); setFormVisible(true); }} style={styles.addOrderButton}><Text style={styles.addOrderButtonText}>+ Apply leave</Text></Pressable></View><LeaveCalendar month={month} requests={requests} events={events} onDayPress={(day, delta) => delta ? setMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1)) : (() => { setInitialDate(day); setFormVisible(true); })()} /><View style={styles.panel}><View style={styles.panelHeader}><Text style={styles.panelTitle}>Leave requests</Text><Text style={styles.panelHint}>{requests.length} total</Text></View>{requests.length ? requests.map((request, index) => <View key={`${request.id || index}-${index}`} style={styles.listRow}><View style={[styles.iconCircle, { backgroundColor: `${leaveStatusColor(request.status)}22` }]}><Text style={[styles.iconText, { color: leaveStatusColor(request.status) }]}>{request.code || 'L'}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{displayOrderDate(request.from || request.from_date)} - {displayOrderDate(request.to || request.to_date)}</Text><Text style={styles.rowDetail}>{request.reason || request.remarks || 'No reason provided'} - {number(request.days || request.total_days)} days</Text></View><Text style={[styles.rowStatus, { color: leaveStatusColor(request.status) }]}>{request.status || 'In Process'}</Text></View>) : <Text style={styles.emptyText}>No leave requests found.</Text>}</View></> : null}</StateView></ScrollView><LeaveFormModal visible={formVisible} initialDate={initialDate} balances={balances} requests={requests} codes={codes} onClose={() => setFormVisible(false)} onSaved={() => { setFormVisible(false); load(); }} /></ModuleShell>;
}

export function LegacyAspCampaignScreen() {
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const load = async () => { setLoading(true); setError(''); try { const [orders, options] = await Promise.all([authService.getAspCampaignOrders(), authService.getAspCampaignOptions()]); setData({ ...(orders || {}), options: options || {} }); } catch (e) { setError(e.message || 'Unable to load ASP Sanjevani.'); } finally { setLoading(false); } };
  useEffect(() => { const request = setTimeout(load, 0); return () => clearTimeout(request); }, []);
  const orders = list(data?.orders); const total = orders.reduce((sum, order) => sum + number(order.amount), 0);
  return <ModuleShell title="ASP Sanjevani" subtitle="Review campaign orders and product activity."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><StateView loading={loading && !data} error={error} onRetry={load}>{data ? <><View style={styles.summaryRow}><SummaryCard label="Orders" value={orders.length} detail="Campaign orders" /><SummaryCard label="Value" value={money(total)} detail="Total campaign value" tone="green" /><SummaryCard label="Products" value={list(data.options?.products).length} detail="Available products" tone="purple" /></View><View style={styles.panel}><Text style={styles.panelTitle}>Campaign orders</Text>{orders.length ? orders.map((order, index) => <View key={`${order.order_id || index}-${index}`} style={styles.listRow}><View style={styles.iconCircle}><Text style={styles.iconText}>A</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{order.customer || 'Customer'}</Text><Text style={styles.rowDetail}>{order.date} · {order.order_to || 'Order'} · {order.status || 'Draft'}</Text></View><Text style={styles.amount}>{money(order.amount)}</Text></View>) : <Text style={styles.emptyText}>No ASP campaign orders found.</Text>}</View></> : null}</StateView></ScrollView></ModuleShell>;
}

function CampaignForm({ variant = 'asp', visible, options, onClose, onSaved }) {
  const isOvd = variant === 'ovd';
  const [customerId, setCustomerId] = useState(null);
  const [orderToId, setOrderToId] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const products = list(options?.products);

  useEffect(() => {
    if (!visible) return;
    const request = setTimeout(() => { setCustomerId(null); setOrderToId(null); setQuantities({}); setError(''); }, 0);
    return () => clearTimeout(request);
  }, [visible]);

  const save = async () => {
    if (customerId == null || orderToId == null) { setError('Select Customer Name and Order To.'); return; }
    const items = [];
    for (const product of products) {
      const quantity = Number(quantities[product.product_id || product.id] || 0);
      if (!Number.isFinite(quantity) || quantity < 0 || (!isOvd && quantity > 0 && (quantity < 50 || quantity % 50 !== 0))) { setError(`${product.name || product.product_name}: quantity must be ${isOvd ? 'greater than zero.' : 'at least 50 and in multiples of 50.'}`); return; }
      const freeQuantity = Number(quantities[`${product.product_id || product.id}_free`] || 0);
      if (quantity > 0) items.push({ product_id: product.product_id || product.id, quantity, free_quantity: isOvd ? freeQuantity : 0 });
    }
    if (!items.length) { setError('Enter quantity for at least one product.'); return; }
    setSaving(true);
    setError('');
    try {
      await (isOvd ? authService.saveOvdCampaignOrder : authService.saveAspCampaignOrder)({ customer_id: customerId, order_to_id: orderToId, items });
      onSaved();
    } catch (requestError) {
      setError(requestError.message || 'Unable to save ASP campaign order.');
    } finally {
      setSaving(false);
    }
  };

  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><View style={styles.formSurface}><View style={styles.formHeader}><View><Text style={styles.formTitle}>Add {isOvd ? '1226 OVD' : 'ASP Sanjeevani'}</Text><Text style={styles.formSubtitle}>Create campaign order</Text></View><Pressable accessibilityLabel="Close campaign form" onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>{'\u00D7'}</Text></Pressable></View><ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled"><View style={styles.formCard}><Text style={styles.formSectionTitle}>Order setup</Text><ChoiceList label="Customer Name" value={customerId} placeholder="Select customer" options={list(options?.customers)} onSelect={(value) => { setCustomerId(value); setOrderToId(null); }} disabled={saving} /><ChoiceList label="Order To" value={orderToId} placeholder="Select order-to party" options={list(options?.order_to_options || options?.orderTo)} onSelect={setOrderToId} disabled={saving || customerId == null} /></View><Text style={styles.formSectionTitle}>{isOvd ? 'OVD products' : 'ASP products'}</Text>{products.length ? products.map((product) => { const id = product.product_id || product.id; return <View key={id} style={styles.formProduct}><View style={styles.formProductCopy}><Text style={styles.formProductName}>{product.name || product.product_name || 'Product'}</Text><Text style={styles.formProductRate}>Rate {money(product.rate || product.price)}</Text></View><TextInput accessibilityLabel={`${product.name || 'Product'} quantity`} placeholder={isOvd ? 'Qty' : 'Qty (50+)'} placeholderTextColor={colors.muted} keyboardType="number-pad" value={String(quantities[id] || '')} onChangeText={(value) => setQuantities((current) => ({ ...current, [id]: value.replace(/\D/g, '') }))} style={styles.quantityInput} />{isOvd ? <TextInput accessibilityLabel={`${product.name || 'Product'} free quantity`} placeholder="Free" placeholderTextColor={colors.muted} keyboardType="number-pad" value={String(quantities[`${id}_free`] || '')} onChangeText={(value) => setQuantities((current) => ({ ...current, [`${id}_free`]: value.replace(/\D/g, '') }))} style={styles.quantityInput} /> : null}</View>; }) : <View style={styles.emptyPanel}><Text style={styles.emptyText}>No {isOvd ? 'OVD' : 'ASP'} products are available.</Text></View>}{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving} onPress={save} style={[styles.saveButton, saving && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Saving...' : 'Save campaign order'}</Text></Pressable><Text style={styles.formHint}>Invoice upload is available after the order is saved.</Text></ScrollView></View></Modal>;
}

function CampaignScreen({ variant = 'asp' }) {
  const isOvd = variant === 'ovd';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formVisible, setFormVisible] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const load = useCallback(async () => { setLoading(true); setError(''); try { const [orders, options] = await Promise.all([(isOvd ? authService.getOvdCampaignOrders : authService.getAspCampaignOrders)(), (isOvd ? authService.getOvdCampaignOptions : authService.getAspCampaignOptions)()]); setData({ ...(orders || {}), options: options || {} }); } catch (requestError) { setError(requestError.message || `Unable to load ${isOvd ? 'OVD' : 'ASP'} campaign orders.`); } finally { setLoading(false); } }, [isOvd]);
  useEffect(() => { const request = setTimeout(load, 0); return () => clearTimeout(request); }, [load]);
  const orders = list(data?.orders);
  const total = orders.reduce((sum, order) => sum + number(order.amount), 0);
  const openLink = async (url, label) => { if (!url) { Alert.alert(label, `${label} is not available for this order.`); return; } try { await Linking.openURL(url); } catch { Alert.alert(label, `Unable to open ${label.toLowerCase()}.`); } };
  const reportUrl = (order) => order?.report_url || order?.reportUrl || order?.downloads?.report || order?.exports?.report || null;
  const invoiceUrls = (order) => list(order?.invoice_urls || order?.invoiceUrls || order?.documents).map((item) => typeof item === 'string' ? item : item.url || item.download_url).filter(Boolean);
  return <ModuleShell title={isOvd ? '1226 OVD' : 'ASP Sanjeevani'} subtitle="Review campaign orders and product activity."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><StateView loading={loading && !data} error={error} onRetry={load}>{data ? <><View style={styles.summaryRow}><SummaryCard label="Orders" value={orders.length} detail="Campaign orders" /><SummaryCard label="Value" value={money(total)} detail="Total campaign value" tone="green" /><SummaryCard label="Products" value={list(data.options?.products).length} detail="Available products" tone="purple" /></View><View style={styles.campaignToolbar}><Text style={styles.panelTitle}>Campaign orders</Text><Pressable accessibilityRole="button" onPress={() => setFormVisible(true)} style={styles.addOrderButton}><Text style={styles.addOrderButtonText}>+ Add campaign</Text></Pressable></View>{orders.length ? orders.map((order, index) => <View key={`${order.order_id || order.id || index}-${index}`} style={styles.campaignOrderCard}><View style={styles.campaignOrderHeader}><View style={styles.iconCircle}><Text style={styles.iconText}>{isOvd ? 'O' : 'A'}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{order.customer || order.customer_name || 'Customer'}</Text><Text style={styles.rowDetail}>{order.date || order.order_date || 'Date unavailable'} - {order.order_to || order.orderTo || 'Order'}</Text></View><Text style={styles.amount}>{money(order.amount || order.total)}</Text></View><View style={styles.campaignActions}><Pressable onPress={() => setSelectedOrder(order)} style={styles.campaignAction}><Text style={styles.campaignActionText}>View order</Text></Pressable><Pressable disabled={!reportUrl(order)} onPress={() => openLink(reportUrl(order), 'Report')} style={[styles.campaignAction, !reportUrl(order) && styles.campaignActionDisabled]}><Text style={styles.campaignActionText}>Report</Text></Pressable>{invoiceUrls(order).map((url, invoiceIndex) => <Pressable key={`${url}-${invoiceIndex}`} onPress={() => openLink(url, 'Invoice')} style={styles.campaignAction}><Text style={styles.campaignActionText}>Invoice {invoiceIndex + 1}</Text></Pressable>)}</View></View>) : <View style={styles.emptyPanel}><Text style={styles.emptyText}>No {isOvd ? 'OVD' : 'ASP'} campaign orders found.</Text></View>}</> : null}</StateView></ScrollView><CampaignForm variant={variant} visible={formVisible} options={data?.options} onClose={() => setFormVisible(false)} onSaved={() => { setFormVisible(false); load(); }} />{selectedOrder ? <Modal visible animationType="slide" onRequestClose={() => setSelectedOrder(null)}><ScrollView contentContainerStyle={styles.detailModalContent}><View style={styles.detailModalHeader}><Text style={styles.detailTitle}>Campaign order</Text><Pressable onPress={() => setSelectedOrder(null)}><Text style={styles.detailBackText}>Close</Text></Pressable></View><Text style={styles.detailOrderId}>Order #{selectedOrder.order_id || selectedOrder.id || '-'}</Text><Text style={styles.detailMeta}>{selectedOrder.date || selectedOrder.order_date || 'Date unavailable'}</Text><View style={styles.detailFacts}><Text style={styles.factLabel}>Customer</Text><Text style={styles.factValue}>{selectedOrder.customer || selectedOrder.customer_name || 'Customer'}</Text><Text style={styles.factLabel}>Order To</Text><Text style={styles.factValue}>{selectedOrder.order_to || selectedOrder.orderTo || '-'}</Text><Text style={styles.factLabel}>Status</Text><Text style={styles.factValue}>{statusLabel(selectedOrder.status)}</Text></View>{list(selectedOrder.items || selectedOrder.products).map((item, index) => <View key={`${item.product_id || item.id || index}-${index}`} style={styles.listRow}><View style={styles.rowMain}><Text style={styles.rowTitle}>{item.name || item.product || item.product_name || 'Product'}</Text><Text style={styles.rowDetail}>Quantity: {item.quantity || item.qty || 0}</Text></View><Text style={styles.amount}>{money(item.amount || item.total)}</Text></View>)}</ScrollView></Modal> : null}</ModuleShell>;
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

function ChoiceList({ label, value, placeholder, options, onSelect, disabled }) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => String(choiceId(option)) === String(value));
  return <>
    <View style={styles.choiceWrap}>
      <Text style={styles.formLabel}>{label}</Text>
      <Pressable disabled={disabled} onPress={() => setOpen(true)} style={[styles.choiceButton, disabled && styles.choiceButtonDisabled]}>
        <Text style={[styles.choiceText, !selected && styles.choicePlaceholder]} numberOfLines={1}>{selected?.name || placeholder}</Text>
        <Text style={styles.choiceChevron}>{'\u203A'}</Text>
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
  const save = async () => { if (customerId == null || orderToId == null) { setError('Select a customer and an order-to party.'); return; } const items = []; for (const product of products) { const quantityText = String(quantities[product.product_id] ?? '').trim(); const freeText = String(freeQuantities[product.product_id] ?? '').trim(); const quantity = quantityText === '' ? 0 : Number(quantityText); const freeQuantity = freeText === '' ? 0 : Number(freeText); if (!Number.isFinite(quantity) || !Number.isFinite(freeQuantity) || quantity < 0 || freeQuantity < 0 || (quantity === 0 && freeQuantity > 0)) { setError('Enter valid quantities. Free quantity needs a regular quantity.'); return; } if (quantity > 0) items.push({ product_id: product.product_id, quantity, free_quantity: freeQuantity }); } if (!items.length) { setError('Enter a quantity for at least one product.'); return; } setSaving(true); setError(''); try { await authService.savePobSobOrder({ date: options?.date || dateString(new Date()), customer_id: customerId, order_to_id: orderToId, items }); void recordGpsEvent('pob_sob', user, customerId); onSaved(); } catch (requestError) { setError(requestError.message || 'Unable to save the order.'); } finally { setSaving(false); } };
  return <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}><View style={styles.formSurface}><View style={styles.formHeader}><View><Text style={styles.formTitle}>Add POB / SOB</Text><Text style={styles.formSubtitle}>{options?.date || 'Choose products for today'}</Text></View><Pressable accessibilityLabel="Close order form" onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>×</Text></Pressable></View>{loading && !options ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading order options…</Text></View> : <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled"><View style={styles.formCard}><Text style={styles.formSectionTitle}>Order setup</Text><ChoiceList label="Customer" value={customerId} placeholder="Select customer" options={list(options?.customers)} onSelect={(value) => { setCustomerId(value); loadOptions(value); }} disabled={loading} /><ChoiceList label="Order to" value={orderToId} placeholder={loading ? 'Loading order-to parties…' : 'Select order-to party'} options={list(options?.order_to_options)} onSelect={setOrderToId} disabled={loading || customerId == null} /></View>{categories.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryChips}><Pressable onPress={() => setCategory(null)} style={[styles.categoryChip, !category && styles.categoryChipActive]}><Text style={[styles.categoryChipText, !category && styles.categoryChipTextActive]}>All</Text></Pressable>{categories.map((item) => <Pressable key={item} onPress={() => setCategory(item)} style={[styles.categoryChip, category === item && styles.categoryChipActive]}><Text style={[styles.categoryChipText, category === item && styles.categoryChipTextActive]}>{item}</Text></Pressable>)}</ScrollView> : null}<Text style={styles.formSectionTitle}>Products</Text>{visibleProducts.length ? visibleProducts.map((product) => <View key={product.product_id} style={styles.formProduct}><View style={styles.formProductCopy}><Text style={styles.formProductName}>{product.name}</Text><Text style={styles.formProductRate}>Rate {money(product.rate)}</Text></View><View style={styles.quantityFields}><TextInput accessibilityLabel={`${product.name} quantity`} placeholder="Qty" placeholderTextColor={colors.muted} keyboardType="decimal-pad" value={String(quantities[product.product_id] ?? '')} onChangeText={(value) => setQuantities((current) => ({ ...current, [product.product_id]: value }))} style={styles.quantityInput} /><TextInput accessibilityLabel={`${product.name} free quantity`} placeholder="Free" placeholderTextColor={colors.muted} keyboardType="decimal-pad" value={String(freeQuantities[product.product_id] ?? '')} onChangeText={(value) => setFreeQuantities((current) => ({ ...current, [product.product_id]: value }))} style={styles.quantityInput} /></View></View>) : <View style={styles.emptyPanel}><Text style={styles.emptyText}>No products are available today.</Text></View>}{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving || loading} onPress={save} style={[styles.saveButton, (saving || loading) && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Saving…' : 'Save Draft'}</Text></Pressable></ScrollView>}</View></Modal>;
}

function PobSobForm({ visible, onClose, onSaved }) {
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
      setOrderToId(null);
    } catch (requestError) {
      setOptions(null);
      setError(requestError.message || 'Unable to load order options.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    const request = setTimeout(() => loadOptions(), 0);
    return () => clearTimeout(request);
  }, [loadOptions, visible]);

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
      await authService.savePobSobOrder({ date: options?.date || dateString(new Date()), customer_id: customerId, order_to_id: orderToId, items });
      void recordGpsEvent('pob_sob', user, customerId);
      onSaved();
    } catch (requestError) {
      setError(requestError.message || 'Unable to save the order.');
    } finally {
      setSaving(false);
    }
  };

  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <View style={styles.formSurface}>
      <View style={styles.formHeader}><View><Text style={styles.formTitle}>Add POB / SOB</Text><Text style={styles.formSubtitle}>{options?.date || 'Choose products for today'}</Text></View><Pressable accessibilityLabel="Close order form" onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>{'\u00D7'}</Text></Pressable></View>
      {loading && !options ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading order options...</Text></View> : <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
        <View style={styles.formCard}><Text style={styles.formSectionTitle}>Order setup</Text><ChoiceList label="Customer" value={customerId} placeholder="Select customer" options={list(options?.customers)} onSelect={selectCustomer} disabled={loading} /><ChoiceList label="Order to" value={orderToId} placeholder={loading ? 'Loading order-to parties...' : 'Select order-to party'} options={list(options?.order_to_options)} onSelect={setOrderToId} disabled={loading || customerId == null} />{customerId != null && !loading && !list(options?.order_to_options).length ? <Text style={styles.formError}>No eligible order-to parties are available for this customer.</Text> : null}</View>
        {categories.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryChips}><Pressable onPress={() => setCategory(null)} style={[styles.categoryChip, !category && styles.categoryChipActive]}><Text style={[styles.categoryChipText, !category && styles.categoryChipTextActive]}>All</Text></Pressable>{categories.map((item) => <Pressable key={item} onPress={() => setCategory(item)} style={[styles.categoryChip, category === item && styles.categoryChipActive]}><Text style={[styles.categoryChipText, category === item && styles.categoryChipTextActive]}>{item}</Text></Pressable>)}</ScrollView> : null}
        <Text style={styles.formSectionTitle}>Products</Text>{visibleProducts.length ? visibleProducts.map((product) => <View key={product.product_id} style={styles.formProduct}><View style={styles.formProductCopy}><Text style={styles.formProductName}>{product.name}</Text><Text style={styles.formProductRate}>Rate {money(product.rate)}</Text></View><View style={styles.quantityFields}><TextInput accessibilityLabel={`${product.name} quantity`} placeholder="Qty" placeholderTextColor={colors.muted} keyboardType="decimal-pad" value={String(quantities[product.product_id] ?? '')} onChangeText={(value) => setQuantities((current) => ({ ...current, [product.product_id]: value }))} style={styles.quantityInput} /><TextInput accessibilityLabel={`${product.name} free quantity`} placeholder="Free" placeholderTextColor={colors.muted} keyboardType="decimal-pad" value={String(freeQuantities[product.product_id] ?? '')} onChangeText={(value) => setFreeQuantities((current) => ({ ...current, [product.product_id]: value }))} style={styles.quantityInput} /></View></View>) : <View style={styles.emptyPanel}><Text style={styles.emptyText}>{loading ? 'Loading products...' : 'Select a customer to load products.'}</Text></View>}
        {error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving || loading} onPress={save} style={[styles.saveButton, (saving || loading) && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Saving...' : 'Save Draft'}</Text></Pressable>
      </ScrollView>}
    </View>
  </Modal>;
}

function OrderCalendar({ date, activeType, days, selectedDate, onSelectDate }) {
  const orderDates = new Set(days.filter((day) => list(day.orders).some((order) => (order.type || '').toUpperCase() === activeType)).map((day) => orderDateKey(day.date)));
  const cells = calendarCells(date);
  return <View style={styles.calendarPanel}>
    <View style={styles.weekRow}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, index) => <Text key={`${label}-${index}`} style={styles.weekLabel}>{label}</Text>)}</View>
    <View style={styles.calendarGrid}>{cells.map((day, index) => {
      const key = day ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}` : `empty-${index}`;
      const enabled = Boolean(day && orderDates.has(key));
      const selected = key === selectedDate;
      return <Pressable key={key} accessibilityRole="button" accessibilityState={{ disabled: !enabled, selected }} disabled={!enabled} onPress={() => onSelectDate(key)} style={[styles.calendarDay, enabled && styles.calendarDayEnabled, selected && (activeType === 'POB' ? styles.calendarDayPob : styles.calendarDaySob)]}>
        {day ? <><Text style={[styles.calendarDayText, selected && styles.calendarDayTextSelected, !enabled && styles.calendarDayTextDisabled]}>{day}</Text>{enabled ? <View style={[styles.calendarDot, activeType === 'POB' ? styles.calendarDotPob : styles.calendarDotSob]} /> : null}</> : null}
      </Pressable>;
    })}</View>
  </View>;
}

function OrderDetails({ detail, activeType, onExport }) {
  const products = list(detail?.products || detail?.items || detail?.order_items);
  const customer = detail?.customer || detail?.customer_name || 'Customer';
  const exportPdf = orderExportUrl(detail, 'pdf');
  const exportExcel = orderExportUrl(detail, 'excel') || orderExportUrl(detail, 'xlsx');
  return <View style={styles.detailPanel}>
    <View style={styles.detailHeader}><View style={styles.detailHeaderCopy}><Text style={styles.detailTitle}>Order Details</Text><Text style={styles.detailSubtitle}>{activeType} · {displayOrderDate(detail?.order_date || detail?.date || detail?.created_at)}</Text></View><View style={styles.exportActions}><Pressable onPress={() => onExport('PDF', exportPdf)} style={styles.exportButton}><Text style={styles.exportButtonText}>PDF</Text></Pressable><Pressable onPress={() => onExport('Excel', exportExcel)} style={styles.exportButton}><Text style={styles.exportButtonText}>Excel</Text></Pressable></View></View>
    <View style={styles.detailHero}><View><Text style={styles.detailOrderId}>Order #{detail?.order_id || detail?.orderId || '—'}</Text><Text style={styles.detailMeta}>{statusLabel(detail?.status)}</Text></View><Text style={styles.detailTotal}>{money(detail?.total ?? detail?.amount)}</Text></View>
    <View style={styles.detailFacts}><Text style={styles.factLabel}>Customer</Text><Text style={styles.factValue}>{customer}</Text><Text style={styles.factLabel}>Order To</Text><Text style={styles.factValue}>{detail?.order_to || detail?.orderTo || '—'}</Text><Text style={styles.factLabel}>Employee</Text><Text style={styles.factValue}>{detail?.employee || detail?.employee_name || '—'}</Text></View>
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
  const exportOrder = async (format, url) => {
    if (!url) { Alert.alert(`${format} export`, 'The export link is not available for this order yet.'); return; }
    try { await Linking.openURL(url); } catch { Alert.alert(`${format} export`, 'Unable to open the download link.'); }
  };

  return <ModuleShell title="POB / SOB" subtitle="Review purchase and sales orders by date.">
    <ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}>
      <View style={styles.monthSelector}><Pressable accessibilityLabel="Previous month" onPress={() => setDate((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} style={styles.monthArrow}><Text style={styles.monthArrowText}>{'\u2039'}</Text></Pressable><Text style={styles.monthSelectorTitle}>{formatCalendarMonth(date)}</Text><Pressable accessibilityLabel="Next month" onPress={() => setDate((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))} style={styles.monthArrow}><Text style={styles.monthArrowText}>{'\u203A'}</Text></Pressable></View>
      <StateView loading={loading && !data} error={error} onRetry={() => load()}>{data ? <>
        <View style={styles.summaryRow}><SummaryCard label="POB" value={money(pob)} detail="Purchase orders" /><SummaryCard label="SOB" value={money(sob)} detail="Sales orders" tone="green" /><SummaryCard label="Orders" value={orders.length} detail="This month" tone="purple" /></View>
        <View style={styles.toggleRow}><PobSobToggle value={activeType} onChange={changeType} /><Pressable onPress={() => setFormVisible(true)} style={styles.addOrderButton}><Text style={styles.addOrderButtonText}>+ Add order</Text></Pressable></View>
        {calendarOpen ? <OrderCalendar date={date} activeType={activeType} days={days} selectedDate={selectedDate} onSelectDate={selectDate} /> : <View style={styles.calendarCollapsed}><Text style={styles.calendarCollapsedText}>{selectedDate ? displayOrderDate(selectedDate) : formatCalendarMonth(date)}</Text><Pressable accessibilityLabel="Show calendar" onPress={() => setCalendarOpen(true)} style={styles.calendarIconButton}><Text style={styles.calendarIconText}>{'\u25A6'}</Text></Pressable></View>}
        {selectedOrder ? <View style={styles.detailView}><Pressable accessibilityRole="button" accessibilityLabel="Back to order list" onPress={() => setSelectedOrder(null)} style={styles.detailBackButton}><Text style={styles.detailBackText}>{'\u2039'} Order list</Text></Pressable><OrderDetails detail={selectedOrder} activeType={activeType} onExport={exportOrder} /></View> : selectedDate ? <View style={styles.orderListPanel}><View style={styles.orderListHeader}><View><Text style={styles.panelTitle}>{displayOrderDate(selectedDate)}</Text><Text style={styles.panelHint}>{selectedOrders.length} {activeType} order{selectedOrders.length === 1 ? '' : 's'}</Text></View><Text style={styles.amount}>{money(selectedOrders.reduce((sum, order) => sum + number(order.amount), 0))}</Text></View>{selectedOrders.length ? selectedOrders.map((order, index) => <Pressable key={`${orderId(order) || index}-${index}`} onPress={() => openOrder(order)} style={styles.orderItem}><View style={styles.orderIndex}><Text style={styles.orderIndexText}>{index + 1}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{orderCustomer(order)}</Text><Text style={styles.rowDetail}>Order to: {order.order_to || order.orderTo || '-'}</Text><Text style={styles.rowDetail}>{statusLabel(order.status)}</Text></View><Text style={styles.amount}>{money(order.amount)}</Text></Pressable>) : <Text style={styles.emptyText}>No {activeType} orders for this date.</Text>}</View> : <Text style={styles.calendarHint}>Select a highlighted date to view its orders.</Text>}
        {detailLoading ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading order details...</Text></View> : null}
      </> : null}</StateView>
    </ScrollView>
    <PobSobForm key={formVisible ? 'open' : 'closed'} visible={formVisible} onClose={() => setFormVisible(false)} onSaved={() => { setFormVisible(false); load(); }} />
  </ModuleShell>;
}

const styles = StyleSheet.create({
  leaveToolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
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
  calendarHint: { color: colors.muted, fontSize: 12, paddingVertical: spacing.md, textAlign: 'center' },
  orderListPanel: { marginTop: spacing.sm, marginBottom: spacing.md, padding: spacing.md, borderRadius: 16, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border }, orderListHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: spacing.xs }, orderItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 72, marginTop: spacing.sm, padding: spacing.sm, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, orderIndex: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: '#E1E9ED' }, orderIndexText: { color: colors.navy, fontSize: 14, fontWeight: '900' },
  detailPanel: { marginBottom: spacing.md, padding: spacing.md, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, detailHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.md }, detailHeaderCopy: { flex: 1 }, detailTitle: { color: colors.navy, fontSize: 20, fontWeight: '900' }, detailSubtitle: { color: colors.muted, fontSize: 11, marginTop: 4 }, exportActions: { flexDirection: 'row', gap: spacing.xs }, exportButton: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: 8, backgroundColor: '#E5F2FC', borderWidth: 1, borderColor: '#C8E1F6' }, exportButtonText: { color: colors.blue, fontSize: 10, fontWeight: '900' }, detailHero: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -spacing.md, padding: spacing.md, backgroundColor: colors.navy }, detailOrderId: { color: colors.white, fontSize: 17, fontWeight: '900' }, detailMeta: { color: '#B5CDD5', fontSize: 11, marginTop: 4 }, detailTotal: { color: colors.white, fontSize: 17, fontWeight: '900' }, detailFacts: { display: 'flex', marginBottom: spacing.md, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }, factLabel: { color: colors.muted, fontSize: 10, marginTop: spacing.xs }, factValue: { color: colors.ink, fontSize: 13, fontWeight: '800', marginTop: 2 }, productHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, productRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 62, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }, productIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#EAF1F5' }, productIconText: { color: colors.navy, fontSize: 16 }, drawerOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10, 27, 38, 0.48)' }, drawerBackdrop: { ...StyleSheet.absoluteFillObject }, drawerCard: { maxHeight: '88%', borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: '#F3F6FC', overflow: 'hidden' }, editorDrawerCard: { maxHeight: '82%', borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: '#F3F6FC', overflow: 'hidden' }, drawerHandle: { width: 34, height: 4, alignSelf: 'center', marginTop: 12, marginBottom: 5, borderRadius: 3, backgroundColor: '#3E4650' }, drawerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, paddingVertical: spacing.sm }, drawerHeaderCopy: { flex: 1, paddingRight: spacing.sm }, drawerTitle: { color: colors.navy, fontSize: 18, fontWeight: '900' }, drawerSubtitle: { color: colors.muted, fontSize: 11, marginTop: 3 }, drawerClose: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: '#E2E8F0' }, drawerCloseText: { color: colors.navy, fontSize: 24, lineHeight: 26 }, drawerContent: { padding: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.xl }, drawerSaveButton: { backgroundColor: colors.navy }, authorizationButton: { alignItems: 'center', marginHorizontal: spacing.md, marginBottom: spacing.md, paddingVertical: 14, borderRadius: 12, backgroundColor: colors.navy }, authorizationButtonText: { color: colors.white, fontSize: 13, fontWeight: '900' }, accordionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }, accordionChevron: { color: colors.navy, fontSize: 22, fontWeight: '900' }, customerList: { marginTop: spacing.sm }, customerListHint: { color: colors.muted, fontSize: 12, paddingVertical: spacing.sm }, customerItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 64, marginTop: spacing.xs, padding: spacing.sm, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, customerAvatar: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#FFF1D9' }, customerAvatarText: { color: '#F39A00', fontSize: 20 }, customerCopy: { flex: 1, minWidth: 0 }, customerName: { color: colors.navy, fontSize: 13, fontWeight: '800' }, customerType: { color: colors.muted, fontSize: 11, marginTop: 3 }, customerBadge: { paddingVertical: 4, paddingHorizontal: 7, borderRadius: 10, fontSize: 10, fontWeight: '900' }, customerBadgeVerified: { color: '#18794E', backgroundColor: '#E5F8F0' }, customerBadgeUnverified: { color: '#B86600', backgroundColor: '#FFF4D6' },
  formSurface: { flex: 1, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 0, backgroundColor: colors.canvas }, formHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, backgroundColor: colors.navy }, formTitle: { color: colors.white, fontSize: 19, fontWeight: '900' }, formSubtitle: { color: '#B5CDD5', fontSize: 11, marginTop: 3 }, formClose: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.14)' }, formCloseText: { color: colors.white, fontSize: 26, lineHeight: 28 }, expenseFormCard: { marginBottom: spacing.md, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.border }, expenseFormHeader: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, backgroundColor: colors.navy }, expenseFormHeaderCopy: { flex: 1, minWidth: 0 }, expenseBackButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' }, expenseBackText: { color: colors.white, fontSize: 29, lineHeight: 31, marginTop: -3 }, expenseCancelButton: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' }, expenseCancelText: { color: colors.white, fontSize: 12, fontWeight: '800' }, formContent: { padding: spacing.md, paddingBottom: spacing.lg }, formCard: { padding: spacing.md, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, formSectionTitle: { color: colors.navy, fontSize: 16, fontWeight: '900', marginBottom: spacing.sm }, formLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', marginBottom: 5 }, choiceWrap: { marginBottom: spacing.md }, choiceButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, borderRadius: 11, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border }, choiceButtonDisabled: { opacity: 0.6 }, choiceText: { flex: 1, color: colors.ink, fontSize: 13, fontWeight: '700' }, choicePlaceholder: { color: colors.muted, fontWeight: '500' }, choiceChevron: { color: colors.blue, fontSize: 18, marginLeft: spacing.sm }, choiceMenu: { marginTop: 4, maxHeight: 180, borderRadius: 11, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, choiceOption: { paddingHorizontal: spacing.md, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border }, choiceOptionText: { color: colors.ink, fontSize: 12 }, choiceEmpty: { color: colors.muted, fontSize: 12, padding: spacing.md }, categoryChips: { gap: spacing.xs, paddingVertical: spacing.md }, categoryChip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, categoryChipActive: { backgroundColor: colors.blue, borderColor: colors.blue }, categoryChipText: { color: colors.muted, fontSize: 11, fontWeight: '800' }, categoryChipTextActive: { color: colors.white }, formProduct: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm, padding: spacing.sm, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, formProductCopy: { flex: 1 }, formProductName: { color: colors.ink, fontSize: 12, fontWeight: '800' }, formProductRate: { color: colors.muted, fontSize: 10, marginTop: 4 }, quantityFields: { flexDirection: 'row', gap: spacing.xs }, quantityInput: { width: 64, height: 40, paddingHorizontal: spacing.sm, borderRadius: 9, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border, color: colors.ink, fontSize: 12, textAlign: 'center' }, formError: { color: '#B42318', fontSize: 12, marginVertical: spacing.sm }, saveButton: { alignItems: 'center', paddingVertical: 13, marginTop: spacing.md, borderRadius: 12, backgroundColor: colors.green }, saveButtonDisabled: { opacity: 0.6 }, saveButtonText: { color: colors.navy, fontSize: 13, fontWeight: '900' },
  panel: { padding: spacing.md, marginBottom: spacing.md, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }, panelTitle: { color: colors.navy, fontSize: 17, fontWeight: '800', marginBottom: spacing.sm }, panelHint: { color: colors.muted, fontSize: 11 },
  tourCalendar: { width: '100%', marginBottom: spacing.md, padding: spacing.md, borderRadius: 18, backgroundColor: colors.white, borderWidth: 2, borderColor: '#B7D8F2' }, tourCalendarCompact: { padding: spacing.sm, borderRadius: 14 }, tourCalendarGrid: { flexDirection: 'row', flexWrap: 'wrap' }, tourCalendarBlank: { width: '14.2857%', minHeight: 124, marginVertical: 3 }, tourCalendarBlankCompact: { minHeight: 52 }, tourCalendarCell: { width: '14.2857%', minHeight: 124, marginVertical: 3, padding: 7, borderRadius: 10, borderWidth: 1, borderColor: '#C6D7E0', backgroundColor: '#F8FAFB' }, tourCalendarCellCompact: { minHeight: 52, padding: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 9 }, tourCalendarCompactToday: { borderWidth: 2, borderColor: '#E04F5F' }, tourCalendarCellHoliday: { backgroundColor: '#FFF0F0', borderColor: '#F4C8C8' }, tourCalendarCellSunday: { backgroundColor: '#EEF1F4', borderColor: '#CBD5DC' }, tourCalendarCellLeave: { backgroundColor: '#FFF4D6', borderColor: '#F0D28A' }, tourCalendarRoute: { backgroundColor: '#E5F2FC', borderColor: '#8FC3E8' }, tourCalendarHoliday: { backgroundColor: '#FFF0F0', borderColor: '#F4C8C8' }, tourCalendarDayBase: { color: colors.navy, fontSize: 14, fontWeight: '900' }, tourCalendarLabel: { marginTop: 5, color: colors.navy, fontSize: 10, lineHeight: 13, fontWeight: '900' }, tourCalendarMeta: { marginTop: 3, color: colors.muted, fontSize: 9, lineHeight: 12 }, tourCalendarCount: { marginTop: 4, color: colors.blue, fontSize: 9, fontWeight: '900' }, tourCalendarHolidayText: { color: '#C62828' }, tourCalendarSundayText: { color: '#52616B' }, tourCalendarLeaveText: { color: '#A15C00' }, tourCalendarOpen: { marginTop: 10, color: colors.muted, fontSize: 10, fontWeight: '800' }, tourLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }, legendItem: { color: colors.blue, fontSize: 10, fontWeight: '800' }, legendHoliday: { color: '#C62828', fontSize: 10, fontWeight: '800' }, legendSunday: { color: '#52616B', fontSize: 10, fontWeight: '800' }, legendLeave: { color: '#A15C00', fontSize: 10, fontWeight: '800' }, legendOpen: { color: colors.muted, fontSize: 10, fontWeight: '800' }, tourCountRow: { display: 'none' }, tourDaySummary: { display: 'none' }, tourDaySummaryTitle: { display: 'none' }, tourDaySummaryText: { display: 'none' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 58, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }, rowMain: { flex: 1, minWidth: 0 }, rowTitle: { color: colors.ink, fontSize: 13, fontWeight: '800' }, rowDetail: { color: colors.muted, fontSize: 10, marginTop: 3 }, rowStatus: { color: colors.green, fontSize: 10, fontWeight: '800' }, amount: { color: colors.navy, fontSize: 12, fontWeight: '900' }, amountStack: { alignItems: 'flex-end' },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 60, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }, dayBadge: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#EAF3FD' }, dayNumber: { color: colors.navy, fontSize: 13, fontWeight: '900' },
  iconCircle: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: colors.blue }, iconText: { color: colors.white, fontWeight: '900' },
  typePill: { width: 42, paddingVertical: 5, alignItems: 'center', borderRadius: 9 }, pobPill: { backgroundColor: '#E5F2FC' }, sobPill: { backgroundColor: '#F0EAFE' }, typePillText: { color: colors.navy, fontSize: 10, fontWeight: '900' },
  dayGroup: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm, marginTop: spacing.sm }, emptyPanel: { padding: spacing.xl, alignItems: 'center', backgroundColor: colors.white, borderRadius: 16 }, emptyText: { color: colors.muted, fontSize: 12, paddingVertical: spacing.sm },
  state: { alignItems: 'center', padding: spacing.xl, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, stateText: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: spacing.sm }, errorTitle: { color: colors.ink, fontWeight: '800' }, retry: { marginTop: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: 9, backgroundColor: colors.blue }, retryText: { color: colors.white, fontWeight: '800' }, closeText: { color: colors.blue, fontSize: 11, fontWeight: '800' }, tourPlanHint: { marginBottom: spacing.md, padding: spacing.sm, borderRadius: 12, backgroundColor: '#EAF5FF' }, tourPlanHintText: { color: colors.navy, fontSize: 11 }, readOnlyInput: { opacity: 0.7 }, detailCallout: { marginBottom: spacing.md, padding: spacing.md, borderRadius: 16, backgroundColor: colors.navy }, detailCalloutEyebrow: { color: '#9BDE48', fontSize: 11, fontWeight: '900', textTransform: 'uppercase' }, detailCalloutTitle: { color: colors.white, fontSize: 22, fontWeight: '900', marginTop: 5 }, detailCalloutMeta: { color: '#B5CDD5', fontSize: 12, marginTop: 5 }, detailFact: { marginBottom: spacing.sm, padding: spacing.md, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, detailFactLabel: { color: colors.muted, fontSize: 11, fontWeight: '800' }, detailFactValue: { color: colors.ink, fontSize: 15, fontWeight: '800', marginTop: 5 }, detailFactSub: { color: colors.blue, fontSize: 12, fontWeight: '800', marginTop: 4 }, tourCalendarContent: { marginTop: 5, padding: 4, borderRadius: 8 }, tourCalendarFieldWork: { backgroundColor: '#E5F2FC' }, tourCalendarMeeting: { backgroundColor: '#FFF4D6' }, tourCalendarLeave: { backgroundColor: '#F0EAFE' }, tourCalendarSunday: { backgroundColor: '#EEF1F4' }, tourCalendarToday: { borderWidth: 2, borderColor: '#E04F5F' }, tourCalendarDay: { width: 30, height: 30, paddingTop: 5, alignSelf: 'flex-start', borderRadius: 15, backgroundColor: colors.white, color: colors.navy, fontSize: 14, fontWeight: '900', textAlign: 'center', textDecorationLine: 'none' },
});

styles.drawerSaveButtonText = { color: colors.white, fontSize: 13, fontWeight: '900' };
