import {
  createContext,
  use,
  useEffect,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';

import { api } from '@/lib/api';
import { Household, type Snapshot } from '@/lib/household';
import { LocalDb } from '@/lib/local-db';
import type {
  LanguagePreference,
  RecurringInput,
  SettingChanges,
  ThemePreference,
  TransactionInput,
} from '@/lib/types';

/** How often to look for the other person's changes while the app is on screen. */
const POLL_MS = 20_000;

/** How long a deleted entry can be brought back. */
const UNDO_MS = 8000;

/** The entry that can still be brought back, until the bar that offers it goes away. */
type Deleted = { id: string; fromSeries: boolean };

type Store = Snapshot & {
  lastDeleted: Deleted | null;
  pair: (code: string, name: string) => Promise<void>;
  syncNow: () => void;
  addTransaction: (input: TransactionInput) => Promise<void>;
  updateTransaction: (id: string, input: TransactionInput) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  undoDelete: (id: string) => Promise<void>;
  addRecurring: (input: RecurringInput) => Promise<void>;
  makeRecurring: (id: string, input: RecurringInput) => Promise<void>;
  updateRecurring: (id: string, input: RecurringInput) => Promise<void>;
  stopRecurring: (id: string) => Promise<void>;
  updateSettings: (changes: SettingChanges) => Promise<void>;
  setTheme: (theme: ThemePreference) => Promise<void>;
  setLanguage: (language: LanguagePreference) => Promise<void>;
};

const HouseholdContext = createContext<Household | null>(null);
const DeletedContext = createContext<
  [Deleted | null, Dispatch<SetStateAction<Deleted | null>>]
>([null, () => {}]);

/** Renders nothing until this phone's data is loaded, then keeps it in sync. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [household, setHousehold] = useState<Household | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [lastDeleted, setLastDeleted] = useState<Deleted | null>(null);

  useEffect(() => {
    Household.open(new LocalDb(), api).then(setHousehold, setError);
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

  useEffect(() => {
    if (!lastDeleted) return;
    const timer = setTimeout(() => setLastDeleted(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [lastDeleted]);

  if (error) throw error;
  if (!household) return null;
  return (
    <HouseholdContext value={household}>
      <DeletedContext value={[lastDeleted, setLastDeleted]}>{children}</DeletedContext>
    </HouseholdContext>
  );
}

export function useStore(): Store {
  const household = use(HouseholdContext);
  const [lastDeleted, setLastDeleted] = use(DeletedContext);
  if (!household) throw new Error('useStore must be used inside StoreProvider');
  const snapshot = useSyncExternalStore(household.subscribe, household.getSnapshot);
  return {
    ...snapshot,
    lastDeleted,
    pair: (code, name) => household.pair(code, name),
    syncNow: () => void household.sync(),
    addTransaction: (input) => household.addTransaction(input),
    updateTransaction: (id, input) => household.updateTransaction(id, input),
    deleteTransaction: async (id) => {
      const entry = snapshot.transactions.find((t) => t.id === id);
      await household.deleteTransaction(id);
      setLastDeleted({ id, fromSeries: Boolean(entry?.recurringId) });
    },
    undoDelete: async (id) => {
      await household.undoDelete(id);
      // Another entry may have been deleted meanwhile, and that one can still be brought back.
      setLastDeleted((current) => (current?.id === id ? null : current));
    },
    addRecurring: (input) => household.addRecurring(input),
    makeRecurring: (id, input) => household.makeRecurring(id, input),
    updateRecurring: (id, input) => household.updateRecurring(id, input),
    stopRecurring: (id) => household.stopRecurring(id),
    updateSettings: (changes) => household.updateSettings(changes),
    setTheme: (theme) => household.setTheme(theme),
    setLanguage: (language) => household.setLanguage(language),
  };
}
