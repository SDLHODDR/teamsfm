import React, { createContext, useContext, useMemo, useState } from 'react';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [activeRoute, setActiveRoute] = useState('dashboard');
  const [nonReportingDate, setNonReportingDate] = useState(null);
  const value = useMemo(() => ({ activeRoute, setActiveRoute, nonReportingDate, setNonReportingDate }), [activeRoute, nonReportingDate]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useAppContext must be used within AppProvider');
  return context;
}
