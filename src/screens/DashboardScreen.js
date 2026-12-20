import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import DashboardHeader from '../components/DashboardHeader';
import { DashboardAdditionalActions, InsightsModern, LeaderboardV2, QuickActions, ReportingStatus, TodayTourPlan, TopCounts } from '../components/dashboard/DashboardSections';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { spacing } from '../theme';
import { formatIstDate, getIstGreeting } from '../utils/formatters';

// Dashboard figures are current-month to date. The backend also uses the current month.
const DASHBOARD_TEST_MONTH_OFFSET = 0;

function getDashboardMonthDate() {
  const date = new Date();
  return new Date(date.getFullYear(), date.getMonth() + DASHBOARD_TEST_MONTH_OFFSET, 15);
}

function getDashboardMonth(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function getPreviousLeaderboardMonth(date = new Date()) {
  const previous = new Date(date.getFullYear(), date.getMonth() - 1, 1);
  return `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, '0')}`;
}

function firstValue(source, keys) {
  for (const key of keys) {
    const value = source?.[key];
    if (value !== undefined && value !== null && String(value).trim()) return String(value).trim();
  }
  return null;
}

function getEmployeeName(employee) {
  return firstValue(employee, [
    'emp_name',
    'employee_name',
    'full_name',
    'name',
    'display_name',
    'login_id',
  ]) || 'Employee';
}

function getEmployeeArea(employee) {
  const geography = employee?.geography || employee?.geo;
  const area = firstValue(employee, [
    'geo_name',
    'geography_name',
    'location',
    'location_name',
    'territory',
    'territory_name',
    'hq_label',
    'hq_name',
  ]) || firstValue(geography, [
    'geo_name',
    'name',
    'location',
    'territory',
    'hq_label',
    'hq_name',
  ]);

  if (!area) return 'PSR';
  return area.toLowerCase().startsWith('psr') ? area : `PSR - ${area}`;
}

function getEmployeeDetails(employee) {
  const geography = employee?.geography || employee?.geo;
  return [
    firstValue(employee, ['emp_code', 'employee_code', 'empCode']) && `Employee Code: ${firstValue(employee, ['emp_code', 'employee_code', 'empCode'])}`,
    firstValue(employee, ['geo_name', 'geography_name']) || firstValue(geography, ['geo_name', 'name']) ? `GEO: ${firstValue(employee, ['geo_name', 'geography_name']) || firstValue(geography, ['geo_name', 'name'])}` : null,
    firstValue(employee, ['division_name', 'division']) && `Division: ${firstValue(employee, ['division_name', 'division'])}`,
    firstValue(employee, ['hq_label', 'hq_name']) || firstValue(geography, ['hq_label', 'hq_name']) ? `HQ: ${firstValue(employee, ['hq_label', 'hq_name']) || firstValue(geography, ['hq_label', 'hq_name'])}` : null,
  ].filter(Boolean);
}

function getEmployeePhoto(employee) {
  const photo = firstValue(employee, ['emp_pic', 'employee_pic', 'photo', 'image']);
  const apiBaseUrl = (process.env.EXPO_PUBLIC_API_BASE_URL || '').replace(/\/$/, '');
  if (!photo || !apiBaseUrl) return null;
  if (/^https?:\/\//i.test(photo)) return photo;
  return `${apiBaseUrl}/${photo.replace(/^\/+/, '')}`;
}

export default function DashboardScreen() {
  const { signOut, employeeContext } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [tourPlan, setTourPlan] = useState(null);
  const [tourPlanLoading, setTourPlanLoading] = useState(true);
  const [tourPlanError, setTourPlanError] = useState(null);
  const [pobSob, setPobSob] = useState(null);
  const [expenses, setExpenses] = useState(null);
  const [leaderboard, setLeaderboard] = useState({ rows: [], loading: true });
  const [leaderboardScope, setLeaderboardScope] = useState('geo');
  const [leaderboardPeriod, setLeaderboardPeriod] = useState('monthly');
  const [leaderboardPeriodValue, setLeaderboardPeriodValue] = useState(() => getPreviousLeaderboardMonth());
  const { setActiveRoute } = useAppContext();
  const { isTablet, isLandscape } = useResponsiveLayout();
  const wide = isTablet && isLandscape;
  const phone = !isTablet;
  const dashboardMonthDate = useMemo(() => getDashboardMonthDate(), []);
  const dashboardMonth = useMemo(() => getDashboardMonth(dashboardMonthDate), [dashboardMonthDate]);

  function updateTourCustomer(updatedCustomer) {
    setTourPlan((current) => current ? { ...current, customers: (current.customers || []).map((customer) => customer.customer_id === updatedCustomer.customer_id ? { ...customer, ...updatedCustomer } : customer) } : current);
  }

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      authService.getDashboard(),
      authService.getExpenses(),
      authService.getPobSob(dashboardMonth),
      authService.getTodayTourPlan(),
    ]).then(([dashboardResult, expensesResult, pobSobResult, tourPlanResult]) => {
      if (!active) return;
      setTourPlanError(null);
      setDashboardLoading(false);
      if (dashboardResult.status === 'fulfilled') setDashboard(dashboardResult.value);
      if (expensesResult.status === 'fulfilled') setExpenses(expensesResult.value);
      if (pobSobResult.status === 'fulfilled') setPobSob(pobSobResult.value);
      if (tourPlanResult.status === 'fulfilled') setTourPlan(tourPlanResult.value);
      if (tourPlanResult.status === 'rejected') setTourPlanError(tourPlanResult.reason?.message || "Today's tour plan could not be loaded.");
      setTourPlanLoading(false);
    });

    return () => { active = false; };
  }, [dashboardMonth, dashboardMonthDate, employeeContext?.emp_level]);

  useEffect(() => {
    let active = true;
    // Future role-based access:
    // if (Number(employeeContext?.emp_level) > 2) return undefined;
    const loadingTimer = setTimeout(() => {
      if (active) setLeaderboard((current) => ({ ...(current || {}), loading: true, error: false }));
    }, 0);
    authService.getLeaderboard(leaderboardScope, leaderboardPeriod, leaderboardPeriodValue).then((data) => {
      if (active) setLeaderboard({ ...(data || { rows: [] }), loading: false, error: false });
    }).catch((requestError) => {
      if (active) setLeaderboard((current) => ({ ...(current || {}), loading: false, error: true, errorMessage: requestError?.message || 'Unknown API error' }));
    });
    return () => { active = false; clearTimeout(loadingTimer); };
  }, [employeeContext?.emp_level, leaderboardScope, leaderboardPeriod, leaderboardPeriodValue]);

  function handleLeaderboardPeriodChange(nextPeriod) {
    const currentYear = new Date().getFullYear();
    const financialYearStart = new Date().getMonth() >= 3 ? currentYear : currentYear - 1;
    const nextValue = nextPeriod === 'monthly' ? getPreviousLeaderboardMonth() : nextPeriod === 'cycle' ? `${financialYearStart}-C1` : String(currentYear);
    setLeaderboard({ rows: [], loading: true, error: false });
    setLeaderboardPeriod(nextPeriod);
    setLeaderboardPeriodValue(nextValue);
  }

  function handleLeaderboardScopeChange(nextScope) {
    setLeaderboard({ rows: [], loading: true, error: false });
    setLeaderboardScope(nextScope);
  }

  function handleLeaderboardPeriodValueChange(nextValue) {
    setLeaderboard({ rows: [], loading: true, error: false });
    setLeaderboardPeriodValue(nextValue);
  }

  return <View style={[styles.screen, wide && styles.wideScreen]}>{[
    <DashboardHeader
      key="dashboard-header"
      compact={!isLandscape}
      phone={phone}
      tabletPortrait={isTablet && !isLandscape}
      sidebarLayout={isLandscape}
      employeeName={getEmployeeName(employeeContext)}
      employeeArea={getEmployeeArea(employeeContext)}
      employeeDetails={getEmployeeDetails(employeeContext)}
      employeePhoto={getEmployeePhoto(employeeContext)}
      greeting={getIstGreeting()}
      date={formatIstDate()}
      signOut={signOut}
    />,
    <TopCounts key="dashboard-counts" compact={!wide} phone={phone} dashboard={dashboard} tourPlan={tourPlan} pobSob={pobSob} expenses={expenses} loading={dashboardLoading} />,
    <LeaderboardV2 key={`dashboard-leaderboard-${leaderboardScope}-${leaderboardPeriod}-${leaderboardPeriodValue}`} data={leaderboard} compact={!wide} scope={leaderboardScope} period={leaderboardPeriod} periodValue={leaderboardPeriodValue} employee={employeeContext} dashboard={dashboard} onScopeChange={handleLeaderboardScopeChange} onPeriodChange={handleLeaderboardPeriodChange} onPeriodValueChange={handleLeaderboardPeriodValueChange} />,
    <View key={wide ? 'dashboard-wide' : 'dashboard-stacked'} style={[styles.middleLayout, wide && styles.wideMiddleLayout]}>
      <TodayTourPlan compact={!wide && !isTablet} phone={phone} tourPlan={tourPlan} loading={tourPlanLoading} error={tourPlanError} onCustomerUpdated={updateTourCustomer} />
      <View style={[styles.insightsColumn, wide && styles.wideInsights]}><InsightsModern phone={phone} tourPlan={tourPlan} pobSob={pobSob} expenses={expenses} loading={dashboardLoading} /></View>
    </View>,
    <ReportingStatus key="dashboard-reporting" dashboard={dashboard} loading={dashboardLoading} setActiveRoute={setActiveRoute} />,
    <QuickActions key="dashboard-quick-actions" setActiveRoute={setActiveRoute} compact={!wide} phone={phone} dashboard={dashboard} />,
    <DashboardAdditionalActions key="dashboard-additional-actions" setActiveRoute={setActiveRoute} compact={!wide} dashboard={dashboard} employee={employeeContext} />,
  ]}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingBottom: spacing.md },
  wideScreen: { paddingBottom: 0 },
  middleLayout: { gap: spacing.md, minWidth: 0 },
  wideMiddleLayout: { flex: 1, width: '100%', minWidth: 0, flexDirection: 'row', alignItems: 'stretch' },
  insightsColumn: { gap: spacing.md, minWidth: 0 },
  wideInsights: { flex: 1, minWidth: 0 },
});
