'use client';

import { createContext, useContext, ReactNode } from 'react';
import { Me } from './api';

export const AppContext = createContext<{ me: Me; lookups: any }>(null as any);

export function AppProvider({ me, lookups, children }: { me: Me; lookups: any; children: ReactNode }) {
  return <AppContext.Provider value={{ me, lookups }}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
