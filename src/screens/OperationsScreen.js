import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AppHeader from '../components/AppHeader';
import { authService } from '../services/authService';
import { colors, spacing } from '../theme';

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
  return <View><AppHeader title={title} subtitle={subtitle} />{children}</View>;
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
  const [date, setDate] = useState(new Date());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async (target = date) => { setLoading(true); setError(''); try { setData(await authService.getTourPlans(monthKey(target))); } catch (e) { setError(e.message || 'Unable to load tour plans.'); } finally { setLoading(false); } }, [date]);
  useEffect(() => { const request = setTimeout(() => load(), 0); return () => clearTimeout(request); }, [load]);
  const days = list(data?.days);
  return <ModuleShell title="Tour Plans" subtitle="Plan and review monthly field activity."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}><MonthBar date={date} onMove={(amount) => setDate((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1))} status={data?.status === 'A' ? 'Approved' : data?.status === 'T' ? 'Pending authorization' : 'Draft'} /><StateView loading={loading && !data} error={error} onRetry={() => load()}>{data ? <><View style={styles.summaryRow}><SummaryCard label="Planned days" value={days.length} detail="This month" /><SummaryCard label="Routes" value={days.filter((day) => day.route_id || day.routeId).length} detail="Route activities" tone="green" /><SummaryCard label="Status" value={data.status === 'A' ? 'Approved' : 'Draft'} detail="Plan state" tone="purple" /></View><View style={styles.panel}><Text style={styles.panelTitle}>Monthly activity</Text>{days.length ? days.map((day, index) => <View key={`${day.date || index}-${index}`} style={styles.timelineRow}><View style={styles.dayBadge}><Text style={styles.dayNumber}>{String(day.date || index + 1).padStart(2, '0')}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{day.title || day.summary || day.activity || 'Open activity'}</Text><Text style={styles.rowDetail}>{day.weekday || day.activity_type || 'Planned activity'}{day.remarks ? ` · ${day.remarks}` : ''}</Text></View><Text style={styles.rowStatus}>{day.kind === 'route' ? 'Route' : day.kind || 'Planned'}</Text></View>) : <Text style={styles.emptyText}>No tour plan entries for this month.</Text>}</View></> : null}</StateView></ScrollView></ModuleShell>;
}

export function ExpensesScreen() {
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const load = async () => { setLoading(true); setError(''); try { setData(await authService.getExpenses()); } catch (e) { setError(e.message || 'Unable to load expenses.'); } finally { setLoading(false); } };
  useEffect(() => { const request = setTimeout(load, 0); return () => clearTimeout(request); }, []);
  const months = list(data?.months); const current = months.find((month) => month.is_current) || months[0];
  return <ModuleShell title="Expenses" subtitle="Review monthly expense activity and totals."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><StateView loading={loading && !data} error={error} onRetry={load}>{current ? <><View style={styles.summaryRow}><SummaryCard label="Current total" value={money(current.total)} detail={current.label} tone="green" /><SummaryCard label="Entries" value={current.items?.length || 0} detail="Expense items" /><SummaryCard label="Status" value={current.status || 'Submitted'} detail="Current month" tone="purple" /></View><View style={styles.panel}><Text style={styles.panelTitle}>{current.label}</Text>{list(current.items).length ? current.items.map((item, index) => <View key={`${item.type}-${index}`} style={styles.listRow}><View style={styles.iconCircle}><Text style={styles.iconText}>₹</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{item.type}</Text><Text style={styles.rowDetail}>{item.remark || 'No remark added'}</Text></View><Text style={styles.amount}>{money(item.amount)}</Text></View>) : <Text style={styles.emptyText}>No expenses recorded for this month.</Text>}</View><View style={styles.panel}><Text style={styles.panelTitle}>Previous months</Text>{months.slice(1).map((month) => <View key={month.month} style={styles.listRow}><View style={styles.rowMain}><Text style={styles.rowTitle}>{month.label}</Text><Text style={styles.rowDetail}>{month.status}</Text></View><Text style={styles.amount}>{money(month.total)}</Text></View>)}</View></> : <View style={styles.emptyPanel}><Text style={styles.emptyText}>No expense history returned.</Text></View>}</StateView></ScrollView></ModuleShell>;
}

export function ReportsScreen() {
  const [date, setDate] = useState(new Date()); const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [daily, setDaily] = useState(null);
  const load = useCallback(async (target = date) => { setLoading(true); setError(''); try { setData(await authService.getMonthlyReport(monthKey(target))); } catch (e) { setError(e.message || 'Unable to load reports.'); } finally { setLoading(false); } }, [date]);
  useEffect(() => { const request = setTimeout(() => load(), 0); return () => clearTimeout(request); }, [load]);
  const days = list(data?.days); const pob = days.reduce((sum, day) => sum + number(day.pob), 0); const sob = days.reduce((sum, day) => sum + number(day.sob), 0);
  const openDay = async (day) => { try { setDaily(await authService.getDailyReport(day.date)); } catch (e) { setError(e.message || 'Unable to load daily report.'); } };
  return <ModuleShell title="Monthly Reports" subtitle="Review daily activity and POB/SOB performance."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}><MonthBar date={date} onMove={(amount) => setDate((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1))} status={data?.label} /><StateView loading={loading && !data} error={error} onRetry={() => load()}>{data ? <><View style={styles.summaryRow}><SummaryCard label="POB total" value={money(pob)} detail="Monthly total" /><SummaryCard label="SOB total" value={money(sob)} detail="Monthly total" tone="green" /><SummaryCard label="Active days" value={days.length} detail="Reported days" tone="purple" /></View><View style={styles.panel}><Text style={styles.panelTitle}>Daily report</Text>{days.length ? days.map((day, index) => <Pressable key={`${day.date}-${index}`} onPress={() => openDay(day)} style={styles.listRow}><View style={styles.dayBadge}><Text style={styles.dayNumber}>{day.day || index + 1}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{day.summary || day.kind || 'Daily activity'}</Text><Text style={styles.rowDetail}>{day.date}{day.route_id ? ` · Route ${day.route_id}` : ''}</Text></View><View style={styles.amountStack}><Text style={styles.amount}>{money(number(day.pob) + number(day.sob))}</Text><Text style={styles.rowDetail}>Details ›</Text></View></Pressable>) : <Text style={styles.emptyText}>No daily report entries for this month.</Text>}</View>{daily ? <View style={styles.panel}><View style={styles.panelHeader}><Text style={styles.panelTitle}>Daily details · {daily.date}</Text><Pressable onPress={() => setDaily(null)}><Text style={styles.closeText}>Close</Text></Pressable></View>{list(daily.details).map((detail, index) => <View key={`${detail.customer}-${index}`} style={styles.listRow}><View style={styles.rowMain}><Text style={styles.rowTitle}>{detail.customer}</Text><Text style={styles.rowDetail}>{detail.route_id ? `Route ${detail.route_id}` : 'Unlisted customer'}</Text></View><Text style={styles.amount}>{money(detail.pob)}</Text></View>)}</View> : null}</> : null}</StateView></ScrollView></ModuleShell>;
}

export function LeaveScreen() {
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const load = async () => { setLoading(true); setError(''); try { const [leaveData, options] = await Promise.all([authService.getLeaves(), authService.getLeaveOptions()]); setData({ ...(leaveData || {}), ...(options || {}) }); } catch (e) { setError(e.message || 'Unable to load leave data.'); } finally { setLoading(false); } };
  useEffect(() => { const request = setTimeout(load, 0); return () => clearTimeout(request); }, []);
  return <ModuleShell title="Leave" subtitle="Review leave balances and requests."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><StateView loading={loading && !data} error={error} onRetry={load}>{data ? <><View style={styles.summaryRow}>{list(data.balances || data.leave_balances).slice(0, 3).map((balance, index) => <SummaryCard key={`${balance.code}-${index}`} label={balance.label || balance.code} value={number(balance.available ?? balance.balance)} detail={`${number(balance.unapproved)} pending`} tone={index === 1 ? 'green' : index === 2 ? 'purple' : 'blue'} />)}</View><View style={styles.panel}><View style={styles.panelHeader}><Text style={styles.panelTitle}>Leave requests</Text><Text style={styles.panelHint}>{list(data.requests || data.leaves).length} total</Text></View>{list(data.requests || data.leaves).map((request, index) => <View key={`${request.id || index}-${index}`} style={styles.listRow}><View style={styles.iconCircle}><Text style={styles.iconText}>L</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{request.code || 'Leave request'}</Text><Text style={styles.rowDetail}>{request.from || request.from_date} → {request.to || request.to_date} · {request.days || request.total_days || 0} days</Text></View><Text style={styles.rowStatus}>{request.status || 'In Process'}</Text></View>)}{!list(data.requests || data.leaves).length ? <Text style={styles.emptyText}>No leave requests found.</Text> : null}</View></> : null}</StateView></ScrollView></ModuleShell>;
}

export function AspCampaignScreen() {
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const load = async () => { setLoading(true); setError(''); try { const [orders, options] = await Promise.all([authService.getAspCampaignOrders(), authService.getAspCampaignOptions()]); setData({ ...(orders || {}), options: options || {} }); } catch (e) { setError(e.message || 'Unable to load ASP Sanjevani.'); } finally { setLoading(false); } };
  useEffect(() => { const request = setTimeout(load, 0); return () => clearTimeout(request); }, []);
  const orders = list(data?.orders); const total = orders.reduce((sum, order) => sum + number(order.amount), 0);
  return <ModuleShell title="ASP Sanjevani" subtitle="Review campaign orders and product activity."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><StateView loading={loading && !data} error={error} onRetry={load}>{data ? <><View style={styles.summaryRow}><SummaryCard label="Orders" value={orders.length} detail="Campaign orders" /><SummaryCard label="Value" value={money(total)} detail="Total campaign value" tone="green" /><SummaryCard label="Products" value={list(data.options?.products).length} detail="Available products" tone="purple" /></View><View style={styles.panel}><Text style={styles.panelTitle}>Campaign orders</Text>{orders.length ? orders.map((order, index) => <View key={`${order.order_id || index}-${index}`} style={styles.listRow}><View style={styles.iconCircle}><Text style={styles.iconText}>A</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{order.customer || 'Customer'}</Text><Text style={styles.rowDetail}>{order.date} · {order.order_to || 'Order'} · {order.status || 'Draft'}</Text></View><Text style={styles.amount}>{money(order.amount)}</Text></View>) : <Text style={styles.emptyText}>No ASP campaign orders found.</Text>}</View></> : null}</StateView></ScrollView></ModuleShell>;
}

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

function ChoiceList({ label, value, placeholder, options, onSelect, disabled }) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => String(choiceId(option)) === String(value));
  return <View style={styles.choiceWrap}><Text style={styles.formLabel}>{label}</Text><Pressable disabled={disabled} onPress={() => setOpen((current) => !current)} style={[styles.choiceButton, disabled && styles.choiceButtonDisabled]}><Text style={[styles.choiceText, !selected && styles.choicePlaceholder]} numberOfLines={1}>{selected?.name || placeholder}</Text><Text style={styles.choiceChevron}>{open ? '⌃' : '⌄'}</Text></Pressable>{open ? <View style={styles.choiceMenu}>{options.length ? options.map((option, index) => { const id = choiceId(option); return <Pressable key={id ?? `${label}-${index}`} onPress={() => { onSelect(id); setOpen(false); }} style={styles.choiceOption}><Text style={styles.choiceOptionText} numberOfLines={1}>{option.name}</Text></Pressable>; }) : <Text style={styles.choiceEmpty}>No options available.</Text>}</View> : null}</View>;
}

function PobSobForm({ visible, onClose, onSaved }) {
  const [options, setOptions] = useState(null); const [customerId, setCustomerId] = useState(null); const [orderToId, setOrderToId] = useState(null); const [category, setCategory] = useState(null); const [quantities, setQuantities] = useState({}); const [freeQuantities, setFreeQuantities] = useState({}); const [loading, setLoading] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const loadOptions = useCallback(async (selectedCustomerId) => { setLoading(true); setError(''); try { const next = await authService.getPobSobOptions(selectedCustomerId); setOptions(next); setOrderToId(null); } catch (requestError) { setError(requestError.message || 'Unable to load order options.'); } finally { setLoading(false); } }, []);
  useEffect(() => { if (!visible) return undefined; const request = setTimeout(() => loadOptions(), 0); return () => clearTimeout(request); }, [loadOptions, visible]);
  const products = list(options?.products); const categories = [...new Set(products.map((product) => product.category).filter(Boolean))]; const visibleProducts = products.filter((product) => !category || product.category === category);
  const save = async () => { if (customerId == null || orderToId == null) { setError('Select a customer and an order-to party.'); return; } const items = []; for (const product of products) { const quantityText = String(quantities[product.product_id] ?? '').trim(); const freeText = String(freeQuantities[product.product_id] ?? '').trim(); const quantity = quantityText === '' ? 0 : Number(quantityText); const freeQuantity = freeText === '' ? 0 : Number(freeText); if (!Number.isFinite(quantity) || !Number.isFinite(freeQuantity) || quantity < 0 || freeQuantity < 0 || (quantity === 0 && freeQuantity > 0)) { setError('Enter valid quantities. Free quantity needs a regular quantity.'); return; } if (quantity > 0) items.push({ product_id: product.product_id, quantity, free_quantity: freeQuantity }); } if (!items.length) { setError('Enter a quantity for at least one product.'); return; } setSaving(true); setError(''); try { await authService.savePobSobOrder({ date: options?.date || dateString(new Date()), customer_id: customerId, order_to_id: orderToId, items }); onSaved(); } catch (requestError) { setError(requestError.message || 'Unable to save the order.'); } finally { setSaving(false); } };
  return <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}><View style={styles.formSurface}><View style={styles.formHeader}><View><Text style={styles.formTitle}>Add POB / SOB</Text><Text style={styles.formSubtitle}>{options?.date || 'Choose products for today'}</Text></View><Pressable accessibilityLabel="Close order form" onPress={onClose} style={styles.formClose}><Text style={styles.formCloseText}>×</Text></Pressable></View>{loading && !options ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading order options…</Text></View> : <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled"><View style={styles.formCard}><Text style={styles.formSectionTitle}>Order setup</Text><ChoiceList label="Customer" value={customerId} placeholder="Select customer" options={list(options?.customers)} onSelect={(value) => { setCustomerId(value); loadOptions(value); }} disabled={loading} /><ChoiceList label="Order to" value={orderToId} placeholder={loading ? 'Loading order-to parties…' : 'Select order-to party'} options={list(options?.order_to_options)} onSelect={setOrderToId} disabled={loading || customerId == null} /></View>{categories.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryChips}><Pressable onPress={() => setCategory(null)} style={[styles.categoryChip, !category && styles.categoryChipActive]}><Text style={[styles.categoryChipText, !category && styles.categoryChipTextActive]}>All</Text></Pressable>{categories.map((item) => <Pressable key={item} onPress={() => setCategory(item)} style={[styles.categoryChip, category === item && styles.categoryChipActive]}><Text style={[styles.categoryChipText, category === item && styles.categoryChipTextActive]}>{item}</Text></Pressable>)}</ScrollView> : null}<Text style={styles.formSectionTitle}>Products</Text>{visibleProducts.length ? visibleProducts.map((product) => <View key={product.product_id} style={styles.formProduct}><View style={styles.formProductCopy}><Text style={styles.formProductName}>{product.name}</Text><Text style={styles.formProductRate}>Rate {money(product.rate)}</Text></View><View style={styles.quantityFields}><TextInput accessibilityLabel={`${product.name} quantity`} placeholder="Qty" placeholderTextColor={colors.muted} keyboardType="decimal-pad" value={String(quantities[product.product_id] ?? '')} onChangeText={(value) => setQuantities((current) => ({ ...current, [product.product_id]: value }))} style={styles.quantityInput} /><TextInput accessibilityLabel={`${product.name} free quantity`} placeholder="Free" placeholderTextColor={colors.muted} keyboardType="decimal-pad" value={String(freeQuantities[product.product_id] ?? '')} onChangeText={(value) => setFreeQuantities((current) => ({ ...current, [product.product_id]: value }))} style={styles.quantityInput} /></View></View>) : <View style={styles.emptyPanel}><Text style={styles.emptyText}>No products are available today.</Text></View>}{error ? <Text style={styles.formError}>{error}</Text> : null}<Pressable disabled={saving || loading} onPress={save} style={[styles.saveButton, (saving || loading) && styles.saveButtonDisabled]}><Text style={styles.saveButtonText}>{saving ? 'Saving…' : 'Save Draft'}</Text></Pressable></ScrollView>}</View></Modal>;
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

export function PobSobScreen() {
  const [date, setDate] = useState(new Date()); const [activeType, setActiveType] = useState('POB'); const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [selectedDate, setSelectedDate] = useState(null); const [selectedOrder, setSelectedOrder] = useState(null); const [detailLoading, setDetailLoading] = useState(false); const [formVisible, setFormVisible] = useState(false);
  const load = useCallback(async (target = date) => { setLoading(true); setError(''); setSelectedOrder(null); setSelectedDate(null); try { setData(await authService.getPobSob(monthKey(target))); } catch (e) { setError(e.message || 'Unable to load POB/SOB.'); } finally { setLoading(false); } }, [date]);
  useEffect(() => { const request = setTimeout(() => load(), 0); return () => clearTimeout(request); }, [load]);
  const days = list(data?.days); const orders = days.flatMap((day) => list(day.orders)); const pob = orders.filter((order) => (order.type || '').toUpperCase() === 'POB').reduce((sum, order) => sum + number(order.amount), 0); const sob = orders.filter((order) => (order.type || '').toUpperCase() === 'SOB').reduce((sum, order) => sum + number(order.amount), 0); const activeDays = days.filter((day) => list(day.orders).some((order) => (order.type || '').toUpperCase() === activeType)); const selectedOrders = selectedDate ? list(activeDays.find((day) => orderDateKey(day.date) === selectedDate)?.orders).filter((order) => (order.type || '').toUpperCase() === activeType) : [];
  const changeType = (type) => { setActiveType(type); setSelectedOrder(null); setSelectedDate(null); };
  const openOrder = async (order) => { const id = orderId(order); if (id == null) return; setDetailLoading(true); setError(''); try { setSelectedOrder(await authService.getPobSobOrder(id, orderSource(order, activeType))); } catch (e) { setError(e.message || 'Unable to load order details.'); } finally { setDetailLoading(false); } };
  const exportOrder = async (format, url) => { if (!url) { Alert.alert(`${format} export`, 'The export link is not available for this order yet.'); return; } try { await Linking.openURL(url); } catch { Alert.alert(`${format} export`, 'Unable to open the download link.'); } };
  return <ModuleShell title="POB / SOB" subtitle="Review purchase and sales orders by date."><ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}><View style={styles.monthSelector}><Pressable accessibilityLabel="Previous month" onPress={() => setDate((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} style={styles.monthArrow}><Text style={styles.monthArrowText}>‹</Text></Pressable><Text style={styles.monthSelectorTitle}>{formatCalendarMonth(date)}</Text><Pressable accessibilityLabel="Next month" onPress={() => setDate((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))} style={styles.monthArrow}><Text style={styles.monthArrowText}>›</Text></Pressable></View><StateView loading={loading && !data} error={error} onRetry={() => load()}>{data ? <><View style={styles.summaryRow}><SummaryCard label="POB" value={money(pob)} detail="Purchase orders" /><SummaryCard label="SOB" value={money(sob)} detail="Sales orders" tone="green" /><SummaryCard label="Orders" value={orders.length} detail="This month" tone="purple" /></View><View style={styles.toggleRow}><PobSobToggle value={activeType} onChange={changeType} /><Pressable onPress={() => setFormVisible(true)} style={styles.addOrderButton}><Text style={styles.addOrderButtonText}>＋ Add order</Text></Pressable></View><OrderCalendar date={date} activeType={activeType} days={days} selectedDate={selectedDate} onSelectDate={(day) => { setSelectedDate(day); setSelectedOrder(null); }} />{selectedDate ? <View style={styles.orderListPanel}><View style={styles.orderListHeader}><View><Text style={styles.panelTitle}>{displayOrderDate(selectedDate)}</Text><Text style={styles.panelHint}>{selectedOrders.length} {activeType} order{selectedOrders.length === 1 ? '' : 's'}</Text></View><Text style={styles.amount}>{money(selectedOrders.reduce((sum, order) => sum + number(order.amount), 0))}</Text></View>{selectedOrders.length ? selectedOrders.map((order, index) => <Pressable key={`${orderId(order) || index}-${index}`} onPress={() => openOrder(order)} style={styles.orderItem}><View style={styles.orderIndex}><Text style={styles.orderIndexText}>{index + 1}</Text></View><View style={styles.rowMain}><Text style={styles.rowTitle}>{orderCustomer(order)}</Text><Text style={styles.rowDetail}>Order to: {order.order_to || order.orderTo || '—'}</Text><Text style={styles.rowDetail}>{statusLabel(order.status)}</Text></View><Text style={styles.amount}>{money(order.amount)}</Text></Pressable>) : <Text style={styles.emptyText}>No {activeType} orders for this date.</Text>}</View> : <Text style={styles.calendarHint}>Select a highlighted date to view its orders.</Text>}{detailLoading ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading order details…</Text></View> : null}{selectedOrder ? <OrderDetails detail={selectedOrder} activeType={activeType} onExport={exportOrder} /> : null}</> : null}</StateView></ScrollView><PobSobForm key={formVisible ? 'open' : 'closed'} visible={formVisible} onClose={() => setFormVisible(false)} onSaved={() => { setFormVisible(false); load(); }} /></ModuleShell>;
}

const styles = StyleSheet.create({
  page: { paddingBottom: 120 },
  monthSelector: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 62, marginBottom: spacing.md, paddingHorizontal: spacing.sm, borderRadius: 16, backgroundColor: '#F4F7F9', borderWidth: 1, borderColor: colors.border },
  monthArrow: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: '#DCEAF7' },
  monthArrowText: { color: colors.navy, fontSize: 28, lineHeight: 30 },
  monthSelectorTitle: { color: colors.navy, fontSize: 20, fontWeight: '800' },
  monthBar: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md, padding: spacing.sm, borderRadius: 16, backgroundColor: colors.navy },
  monthButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: '#2D9CE5' },
  monthButtonText: { color: colors.white, fontSize: 28, lineHeight: 30 },
  monthCopy: { flex: 1, alignItems: 'center' }, monthTitle: { color: colors.white, fontSize: 20, fontWeight: '800' }, monthStatus: { color: '#B5CDD5', fontSize: 12, marginTop: 2 },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  summaryCard: { flex: 1, minWidth: 120, minHeight: 98, padding: spacing.sm, borderRadius: 14, borderWidth: 1 }, summaryBlue: { backgroundColor: '#E5F2FC', borderColor: '#C8E1F6' }, summaryGreen: { backgroundColor: '#E5F8F0', borderColor: '#C8ECDC' }, summaryPurple: { backgroundColor: '#F0EAFE', borderColor: '#DFD1F7' },
  summaryLabel: { color: colors.ink, fontSize: 12, fontWeight: '700' }, summaryValue: { color: colors.navy, fontSize: 23, fontWeight: '900', marginTop: 7 }, summaryDetail: { color: colors.muted, fontSize: 11, marginTop: 3 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.md },
  addOrderButton: { paddingVertical: 9, paddingHorizontal: spacing.md, borderRadius: 18, backgroundColor: colors.navy }, addOrderButtonText: { color: colors.white, fontSize: 11, fontWeight: '900' },
  orderToggle: { alignSelf: 'center', flexDirection: 'row', marginBottom: spacing.md, borderRadius: 18, overflow: 'hidden', backgroundColor: '#F1F4F6', borderWidth: 1, borderColor: '#7B8790' },
  orderToggleItem: { minWidth: 82, paddingVertical: 8, paddingHorizontal: spacing.md, alignItems: 'center' }, orderTogglePob: { backgroundColor: '#D9E9F8' }, orderToggleSob: { backgroundColor: '#E5F8F0' }, orderToggleText: { color: colors.ink, fontSize: 12, fontWeight: '700' }, orderToggleTextActive: { color: colors.navy, fontWeight: '900' },
  calendarPanel: { marginBottom: spacing.sm, padding: spacing.sm, borderRadius: 16, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border },
  weekRow: { flexDirection: 'row', marginBottom: spacing.xs }, weekLabel: { flex: 1, color: colors.muted, fontSize: 11, fontWeight: '800', textAlign: 'center' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' }, calendarDay: { width: '14.2857%', minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, marginVertical: 2 }, calendarDayEnabled: { backgroundColor: '#E2E9ED' }, calendarDayPob: { backgroundColor: colors.navy }, calendarDaySob: { backgroundColor: '#1E8C78' }, calendarDayText: { color: colors.navy, fontSize: 13, fontWeight: '700' }, calendarDayTextDisabled: { color: '#76909E' }, calendarDayTextSelected: { color: colors.white, fontWeight: '900' }, calendarDot: { width: 5, height: 5, marginTop: 3, borderRadius: 3 }, calendarDotPob: { backgroundColor: '#9BDE48' }, calendarDotSob: { backgroundColor: '#D8F6A6' },
  calendarHint: { color: colors.muted, fontSize: 12, paddingVertical: spacing.md, textAlign: 'center' },
  orderListPanel: { marginTop: spacing.sm, marginBottom: spacing.md, padding: spacing.md, borderRadius: 16, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border }, orderListHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: spacing.xs }, orderItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 72, marginTop: spacing.sm, padding: spacing.sm, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, orderIndex: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: '#E1E9ED' }, orderIndexText: { color: colors.navy, fontSize: 14, fontWeight: '900' },
  detailPanel: { marginBottom: spacing.md, padding: spacing.md, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, detailHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.md }, detailHeaderCopy: { flex: 1 }, detailTitle: { color: colors.navy, fontSize: 20, fontWeight: '900' }, detailSubtitle: { color: colors.muted, fontSize: 11, marginTop: 4 }, exportActions: { flexDirection: 'row', gap: spacing.xs }, exportButton: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: 8, backgroundColor: '#E5F2FC', borderWidth: 1, borderColor: '#C8E1F6' }, exportButtonText: { color: colors.blue, fontSize: 10, fontWeight: '900' }, detailHero: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -spacing.md, padding: spacing.md, backgroundColor: colors.navy }, detailOrderId: { color: colors.white, fontSize: 17, fontWeight: '900' }, detailMeta: { color: '#B5CDD5', fontSize: 11, marginTop: 4 }, detailTotal: { color: colors.white, fontSize: 17, fontWeight: '900' }, detailFacts: { display: 'flex', marginBottom: spacing.md, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }, factLabel: { color: colors.muted, fontSize: 10, marginTop: spacing.xs }, factValue: { color: colors.ink, fontSize: 13, fontWeight: '800', marginTop: 2 }, productHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, productRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 62, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }, productIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#EAF1F5' }, productIconText: { color: colors.navy, fontSize: 16 },
  formSurface: { flex: 1, backgroundColor: colors.canvas }, formHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, backgroundColor: colors.navy }, formTitle: { color: colors.white, fontSize: 19, fontWeight: '900' }, formSubtitle: { color: '#B5CDD5', fontSize: 11, marginTop: 3 }, formClose: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.14)' }, formCloseText: { color: colors.white, fontSize: 26, lineHeight: 28 }, formContent: { padding: spacing.md, paddingBottom: 120 }, formCard: { padding: spacing.md, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, formSectionTitle: { color: colors.navy, fontSize: 16, fontWeight: '900', marginBottom: spacing.sm }, formLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', marginBottom: 5 }, choiceWrap: { marginBottom: spacing.md }, choiceButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, borderRadius: 11, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border }, choiceButtonDisabled: { opacity: 0.6 }, choiceText: { flex: 1, color: colors.ink, fontSize: 13, fontWeight: '700' }, choicePlaceholder: { color: colors.muted, fontWeight: '500' }, choiceChevron: { color: colors.blue, fontSize: 18, marginLeft: spacing.sm }, choiceMenu: { marginTop: 4, maxHeight: 180, borderRadius: 11, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, choiceOption: { paddingHorizontal: spacing.md, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border }, choiceOptionText: { color: colors.ink, fontSize: 12 }, choiceEmpty: { color: colors.muted, fontSize: 12, padding: spacing.md }, categoryChips: { gap: spacing.xs, paddingVertical: spacing.md }, categoryChip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, categoryChipActive: { backgroundColor: colors.blue, borderColor: colors.blue }, categoryChipText: { color: colors.muted, fontSize: 11, fontWeight: '800' }, categoryChipTextActive: { color: colors.white }, formProduct: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm, padding: spacing.sm, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, formProductCopy: { flex: 1 }, formProductName: { color: colors.ink, fontSize: 12, fontWeight: '800' }, formProductRate: { color: colors.muted, fontSize: 10, marginTop: 4 }, quantityFields: { flexDirection: 'row', gap: spacing.xs }, quantityInput: { width: 64, height: 40, paddingHorizontal: spacing.sm, borderRadius: 9, backgroundColor: '#F6F8F9', borderWidth: 1, borderColor: colors.border, color: colors.ink, fontSize: 12, textAlign: 'center' }, formError: { color: '#B42318', fontSize: 12, marginVertical: spacing.sm }, saveButton: { alignItems: 'center', paddingVertical: 13, marginTop: spacing.md, borderRadius: 12, backgroundColor: colors.green }, saveButtonDisabled: { opacity: 0.6 }, saveButtonText: { color: colors.navy, fontSize: 13, fontWeight: '900' },
  panel: { padding: spacing.md, marginBottom: spacing.md, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }, panelTitle: { color: colors.navy, fontSize: 17, fontWeight: '800', marginBottom: spacing.sm }, panelHint: { color: colors.muted, fontSize: 11 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 58, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }, rowMain: { flex: 1, minWidth: 0 }, rowTitle: { color: colors.ink, fontSize: 13, fontWeight: '800' }, rowDetail: { color: colors.muted, fontSize: 10, marginTop: 3 }, rowStatus: { color: colors.green, fontSize: 10, fontWeight: '800' }, amount: { color: colors.navy, fontSize: 12, fontWeight: '900' }, amountStack: { alignItems: 'flex-end' },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 60, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }, dayBadge: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#EAF3FD' }, dayNumber: { color: colors.navy, fontSize: 13, fontWeight: '900' },
  iconCircle: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: colors.blue }, iconText: { color: colors.white, fontWeight: '900' },
  typePill: { width: 42, paddingVertical: 5, alignItems: 'center', borderRadius: 9 }, pobPill: { backgroundColor: '#E5F2FC' }, sobPill: { backgroundColor: '#F0EAFE' }, typePillText: { color: colors.navy, fontSize: 10, fontWeight: '900' },
  dayGroup: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm, marginTop: spacing.sm }, emptyPanel: { padding: spacing.xl, alignItems: 'center', backgroundColor: colors.white, borderRadius: 16 }, emptyText: { color: colors.muted, fontSize: 12, paddingVertical: spacing.sm },
  state: { alignItems: 'center', padding: spacing.xl, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, stateText: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: spacing.sm }, errorTitle: { color: colors.ink, fontWeight: '800' }, retry: { marginTop: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: 9, backgroundColor: colors.blue }, retryText: { color: colors.white, fontWeight: '800' }, closeText: { color: colors.blue, fontSize: 11, fontWeight: '800' },
});
