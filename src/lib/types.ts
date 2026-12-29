import type { CategoryId } from '@/constants/categories';

import type { LANGUAGES } from './languages';

export type Kind = 'expense' | 'income';

type Entry = {
  /** Made on the phone, so entries can be added without the server. */
  id: string;
  kind: Kind;
  /** Always hundredths of the main unit, whatever the currency. Integers avoid rounding drift. */
  amountCents: number;
  category: CategoryId;
  note: string;
  /** Name of the person who added it. */
  addedBy: string;
  createdAt: number;
  /** Decides which version wins when two phones change the same entry. */
  updatedAt: number;
  /** Deleted entries are kept as markers so the other phones learn about it. */
  deleted: boolean;
};

export type Transaction = Entry & {
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  /** The series that created it, or null. */
  recurringId: string | null;
};

export type Frequency = 'weekly' | 'biweekly' | 'monthly' | 'yearly';

/** A series. Phones turn it into ordinary transactions as each date arrives. */
export type Recurring = Entry & {
  frequency: Frequency;
  /** The first date. The weekday or day of the month repeats from here. */
  startDate: string;
};

type EntryInput = Pick<Entry, 'kind' | 'amountCents' | 'category' | 'note'>;
export type TransactionInput = EntryInput & { date: string };
export type RecurringInput = EntryInput & { frequency: Frequency; startDate: string };

/** Settings the whole household shares. */
export type SharedSettings = {
  currency: string;
  /** null means no budget is set. */
  monthlyBudgetCents: number | null;
};

/** The currency can't be changed. */
export type SettingChanges = Partial<Omit<SharedSettings, 'currency'>>;

export type SettingRow = {
  [K in keyof SharedSettings]: { key: K; value: SharedSettings[K]; updatedAt: number };
}[keyof SharedSettings];

export type Local<T> = T & {
  /** The server has not confirmed this version yet. */
  dirty: boolean;
  /** Created from a series on this phone and never sent, so it can still be redone. */
  fresh?: boolean;
  /** On a deleted entry: it was still fresh, so undoing the delete makes it fresh again. */
  wasFresh?: boolean;
};

export type ThemePreference = 'system' | 'light' | 'dark';

export type LanguagePreference = 'system' | keyof typeof LANGUAGES;

/** How the home laptop is doing, as the server sends it. */
export type SyncedHealth = {
  lastBackupAt: number | null;
  /** The server decides these. A newer one can send some that this app doesn't know. */
  warnings: string[];
};

export type LaptopHealth = SyncedHealth & { receivedAt: number };

/** What this phone remembers for itself. */
export type DeviceState = {
  theme: ThemePreference;
  language: LanguagePreference;
  /** Set once the phone is paired. */
  name: string | null;
  token: string | null;
  epoch: string | null;
  cursor: number;
  /** null when the server is too old to send it. */
  health: LaptopHealth | null;
};
