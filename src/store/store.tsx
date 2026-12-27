import { getLocales } from 'expo-localization';
import {
  createContext,
  use,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import { api } from '@/lib/api';
import { Household, type Snapshot } from '@/lib/household';
import { LocalDb } from '@/lib/local-db';
import { isSupportedCurrency } from '@/lib/money';
import type { ExpenseInput, SharedSettings, ThemePreference } from '@/lib/types';

/** How often to look for the other person's changes while the app is on screen. */
const POLL_MS = 20_000;

type Store = Snapshot & {
  pair: (code: string, name: string) => Promise<void>;
  syncNow: () => void;
  addExpense: (input: ExpenseInput) => Promise<void>;
  updateExpense: (id: string, input: ExpenseInput) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  updateSettings: (changes: Partial<SharedSettings>) => Promise<void>;
  setTheme: (theme: ThemePreference) => Promise<void>;
};

const HouseholdContext = createContext<Household | null>(null);

function deviceCurrency(): string {
  const code = getLocales()[0]?.currencyCode;
  return isSupportedCurrency(code) ? code : 'EUR';
}

/** Renders nothing until this phone's data is loaded, then keeps it in sync. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [household, setHousehold] = useState<Household | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    Household.open(new LocalDb(), api, deviceCurrency()).then(setHousehold, setError);
    // Asks the browser not to clear the data when the phone runs low on space.
    void navigator.storage?.persist?.();
  }, []);

  useEffect(() => {
    if (!household) return;
    const syncIfVisible = () => {
      if (document.visibilityState === 'visible') void household.sync();
    };
    syncIfVisible();
    const timer = setInterval(syncIfVisible, POLL_MS);
    document.addEventListener('visibilitychange', syncIfVisible);
    window.addEventListener('online', syncIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', syncIfVisible);
      window.removeEventListener('online', syncIfVisible);
    };
  }, [household]);

  if (error) throw error;
  if (!household) return null;
  return <HouseholdContext value={household}>{children}</HouseholdContext>;
}

export function useStore(): Store {
  const household = use(HouseholdContext);
  if (!household) throw new Error('useStore must be used inside StoreProvider');
  const snapshot = useSyncExternalStore(household.subscribe, household.getSnapshot);
  return {
    ...snapshot,
    pair: (code, name) => household.pair(code, name),
    syncNow: () => void household.sync(),
    addExpense: (input) => household.addExpense(input),
    updateExpense: (id, input) => household.updateExpense(id, input),
    deleteExpense: (id) => household.deleteExpense(id),
    updateSettings: (changes) => household.updateSettings(changes),
    setTheme: (theme) => household.setTheme(theme),
  };
}
