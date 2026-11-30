import React, { useEffect, useState } from 'react';
import { AppProvider, useAppContext } from '../context/AppContext';
import { AuthProvider, useAuth } from '../context/AuthContext';
import AppShell from '../components/AppShell';
import DashboardScreen from '../screens/DashboardScreen';
import LoginScreen from '../screens/LoginScreen';
import ModuleScreen from '../screens/ModuleScreen';
import SplashScreen from '../screens/SplashScreen';

function CurrentScreen() {
  const { activeRoute } = useAppContext();
  return activeRoute === 'dashboard' ? <DashboardScreen /> : <ModuleScreen moduleKey={activeRoute} />;
}

function RootNavigator() {
  const { status } = useAuth();
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 2500);
    return () => clearTimeout(timer);
  }, []);

  if (showSplash || status === 'restoring') return <SplashScreen />;
  if (status === 'unauthenticated' || status === 'signing-in') return <LoginScreen />;
  return <AppShell><CurrentScreen /></AppShell>;
}

export default function AppNavigator() {
  return <AuthProvider><AppProvider><RootNavigator /></AppProvider></AuthProvider>;
}
