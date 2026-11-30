import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import DashboardHeader from '../components/DashboardHeader';
import { DashboardStatus, Insights, QuickActions, TodayTourPlan, TopCounts } from '../components/dashboard/DashboardSections';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { spacing } from '../theme';
import { formatIstDate, getIstGreeting } from '../utils/formatters';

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
  const [tourPlan, setTourPlan] = useState(null);
  const { setActiveRoute } = useAppContext();
  const { isTablet, isLandscape } = useResponsiveLayout();
  const wide = isTablet && isLandscape;

  useEffect(() => {
    let active = true;
    authService.getDashboard()
      .then((data) => {
        if (active) setDashboard(data);
      })
      .catch(() => {
        // Keep the existing dashboard cards when the metrics endpoint is unavailable.
      });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    authService.getTodayTourPlan()
      .then((data) => {
        if (active) setTourPlan(data);
      })
      .catch(() => {
        // Keep the existing dashboard cards when tour-plan data is unavailable.
      });

    return () => { active = false; };
  }, []);

  return <View style={[styles.screen, wide && styles.wideScreen]}>
    <DashboardHeader
      compact={!wide}
      sidebarLayout={wide}
      employeeName={getEmployeeName(employeeContext)}
      employeeArea={getEmployeeArea(employeeContext)}
      employeeDetails={getEmployeeDetails(employeeContext)}
      employeePhoto={getEmployeePhoto(employeeContext)}
      greeting={getIstGreeting()}
      date={formatIstDate()}
      signOut={signOut}
    />
    <TopCounts compact={!wide} dashboard={dashboard} tourPlan={tourPlan} />
    <View key={wide ? 'dashboard-wide' : 'dashboard-stacked'} style={[styles.middleLayout, wide && styles.wideMiddleLayout]}>
      <TodayTourPlan compact={!wide && !isTablet} tourPlan={tourPlan} />
      <View style={[styles.insightsColumn, wide && styles.wideInsights]}><Insights tourPlan={tourPlan} /></View>
    </View>
    <QuickActions setActiveRoute={setActiveRoute} compact={!wide} />
    <DashboardStatus signOut={signOut} compact={!wide} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingBottom: spacing.md },
  wideScreen: { paddingBottom: 0 },
  middleLayout: { gap: spacing.md, minWidth: 0 },
  wideMiddleLayout: { flex: 1, width: '100%', minWidth: 0, flexDirection: 'row', alignItems: 'stretch' },
  insightsColumn: { gap: spacing.md, minWidth: 0 },
  wideInsights: { flex: 1, minWidth: 0 },
});
