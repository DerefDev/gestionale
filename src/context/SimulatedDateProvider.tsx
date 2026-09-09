'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'dev_simulated_date';

export const IS_TEST_MODE = process.env.NEXT_PUBLIC_ENABLE_TEST_MODE === 'true';

interface SimulatedDateContextValue {
  /** Data "corrente" da usare in tutta l'app: simulata se il time-travel e' attivo, altrimenti reale. */
  now: Date;
  simulatedDate: Date | null;
  isTestMode: boolean;
  setSimulatedDate: (date: Date | null) => void;
  clearSimulatedDate: () => void;
}

const SimulatedDateContext = createContext<SimulatedDateContextValue | null>(null);

export function SimulatedDateProvider({ children }: { children: React.ReactNode }) {
  const [simulatedDate, setSimulatedDateState] = useState<Date | null>(null);

  useEffect(() => {
    if (!IS_TEST_MODE) return;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) setSimulatedDateState(new Date(stored));
    } catch {
      // localStorage non disponibile (SSR/privacy mode): ignora, si usera' la data reale.
    }
  }, []);

  const setSimulatedDate = useCallback((date: Date | null) => {
    setSimulatedDateState(date);
    try {
      if (date) localStorage.setItem(STORAGE_KEY, date.toISOString());
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignora
    }
  }, []);

  const clearSimulatedDate = useCallback(() => setSimulatedDate(null), [setSimulatedDate]);

  const value = useMemo<SimulatedDateContextValue>(
    () => ({
      now: IS_TEST_MODE && simulatedDate ? simulatedDate : new Date(),
      simulatedDate: IS_TEST_MODE ? simulatedDate : null,
      isTestMode: IS_TEST_MODE,
      setSimulatedDate,
      clearSimulatedDate,
    }),
    [simulatedDate, setSimulatedDate, clearSimulatedDate]
  );

  return <SimulatedDateContext.Provider value={value}>{children}</SimulatedDateContext.Provider>;
}

export function useSimulatedDate() {
  const ctx = useContext(SimulatedDateContext);
  if (!ctx) throw new Error('useSimulatedDate deve essere usato dentro <SimulatedDateProvider>');
  return ctx;
}
