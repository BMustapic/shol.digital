import type { CategoryId } from '@/constants/categories';

export type Expense = {
  /** Made on the phone, so expenses can be added without the server. */
  id: string;
  /** Always hundredths of the main unit, whatever the currency. Integers avoid rounding drift. */
  amountCents: number;
  category: CategoryId;
  note: string;
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  /** Name of the person who added it. */
  addedBy: string;
  createdAt: number;
  /** Decides which version wins when two phones change the same expense. */
  updatedAt: number;
  /** Deleted expenses are kept as markers so the other phones learn about it. */
  deleted: boolean;
};

export type ExpenseInput = Pick<Expense, 'amountCents' | 'category' | 'note' | 'date'>;

/** Settings the whole household shares. */
export type SharedSettings = {
  currency: string;
  /** null means no budget is set. */
  monthlyBudgetCents: number | null;
};

export type SettingRow = {
  [K in keyof SharedSettings]: { key: K; value: SharedSettings[K]; updatedAt: number };
}[keyof SharedSettings];

/** `dirty` marks a change the server has not confirmed yet. */
export type Local<T> = T & { dirty: boolean };

export type ThemePreference = 'system' | 'light' | 'dark';

/** What this phone remembers for itself. */
export type DeviceState = {
  theme: ThemePreference;
  /** Set once the phone is paired. */
  name: string | null;
  token: string | null;
  epoch: string | null;
  cursor: number;
};
