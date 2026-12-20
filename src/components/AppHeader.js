import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme';
import DashboardHeader from './DashboardHeader';
import { useAuth } from '../context/AuthContext';
import { useAppContext } from '../context/AppContext';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { formatIstDate, getIstGreeting } from '../utils/formatters';

function firstValue(source, keys) {
  for (const key of keys) {
    const value = source?.[key];
    if (value !== undefined && value !== null && String(value).trim()) return String(value).trim();
  }
  return null;
}

function employeeName(employee) {
  return firstValue(employee, ['emp_name', 'employee_name', 'full_name', 'name', 'display_name', 'login_id']) || 'Employee';
}

function employeeArea(employee) {
  const geography = employee?.geography || employee?.geo;
  const area = firstValue(employee, ['geo_name', 'geography_name', 'location_name', 'territory_name', 'hq_label', 'hq_name']) || firstValue(geography, ['geo_name', 'name', 'hq_label', 'hq_name']);
  if (!area) return 'PSR';
  return area.toLowerCase().startsWith('psr') ? area : `PSR - ${area}`;
}

function employeeDetails(employee) {
  const geography = employee?.geography || employee?.geo;
  return [
    firstValue(employee, ['emp_code', 'employee_code', 'empCode']) && `Employee Code: ${firstValue(employee, ['emp_code', 'employee_code', 'empCode'])}`,
    firstValue(employee, ['geo_name', 'geography_name']) || firstValue(geography, ['geo_name', 'name']) ? `GEO: ${firstValue(employee, ['geo_name', 'geography_name']) || firstValue(geography, ['geo_name', 'name'])}` : null,
    firstValue(employee, ['division_name', 'division']) && `Division: ${firstValue(employee, ['division_name', 'division'])}`,
    firstValue(employee, ['hq_label', 'hq_name']) || firstValue(geography, ['hq_label', 'hq_name']) ? `HQ: ${firstValue(employee, ['hq_label', 'hq_name']) || firstValue(geography, ['hq_label', 'hq_name'])}` : null,
  ].filter(Boolean);
}

export default function AppHeader({ title, subtitle }) {
  const { signOut, employeeContext } = useAuth();
  const { activeRoute, setActiveRoute } = useAppContext();
  const { isTablet, isLandscape } = useResponsiveLayout();
  const phone = !isTablet;
  const showBack = activeRoute !== 'dashboard';
  return <View style={styles.container}><View style={styles.headerWrap}><DashboardHeader compact={!isLandscape} phone={phone} tabletPortrait={isTablet && !isLandscape} sidebarLayout={isLandscape} employeeName={employeeName(employeeContext)} employeeArea={employeeArea(employeeContext)} employeeDetails={employeeDetails(employeeContext)} greeting={getIstGreeting()} date={formatIstDate()} signOut={signOut} />{showBack ? <Pressable accessibilityRole="button" accessibilityLabel="Go back to Dashboard" onPress={() => setActiveRoute('dashboard')} style={styles.backButton}><Text style={styles.backText}>{'‹'}</Text></Pressable> : null}</View><View style={styles.pageHeading}><Text style={styles.pageTitle}>{title}</Text>{subtitle ? <Text style={styles.pageSubtitle}>{subtitle}</Text> : null}</View></View>;
}

const styles = StyleSheet.create({
  container: { minWidth: 0 },
  headerWrap: { position: 'relative' },
  backButton: { position: 'absolute', left: spacing.md, bottom: 31, zIndex: 30, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.navy, borderWidth: 2, borderColor: colors.white, elevation: 6 },
  backText: { color: colors.white, fontSize: 26, lineHeight: 28, marginTop: -3 },
  pageHeading: { marginTop: -spacing.xs, marginBottom: spacing.md, paddingHorizontal: spacing.xs },
  pageTitle: { color: colors.navy, fontSize: 20, fontWeight: '900' },
  pageSubtitle: { color: colors.muted, fontSize: 11, marginTop: 3 },
});
