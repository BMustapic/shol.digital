import type { CategoryId } from '@/constants/categories';
import { getCategory } from '@/constants/categories';

import { addMonths, dayOfMonth, daysInMonth, monthOf } from './dates';
import type { Expense } from './types';

export function sum(expenses: Expense[]): number {
  return expenses.reduce((total, e) => total + e.amountCents, 0);
}

export function inMonth(expenses: Expense[], monthKey: string): Expense[] {
  return expenses.filter((e) => monthOf(e.date) === monthKey);
}

export type CategoryTotal = { category: CategoryId; cents: number; count: number; share: number };

/** Largest first. `share` is 0–1 of the whole list. */
export function totalsByCategory(expenses: Expense[]): CategoryTotal[] {
  const total = sum(expenses);
  const groups = new Map<CategoryId, { cents: number; count: number }>();
  for (const e of expenses) {
    const group = groups.get(e.category) ?? { cents: 0, count: 0 };
    group.cents += e.amountCents;
    group.count += 1;
    groups.set(e.category, group);
  }
  return [...groups]
    .map(([category, g]) => ({ category, ...g, share: total === 0 ? 0 : g.cents / total }))
    .sort((a, b) => b.cents - a.cents);
}

export type DayGroup = { date: string; cents: number; data: Expense[] };

/** Expects newest-first input, which is how the store keeps it. */
export function groupByDay(expenses: Expense[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const e of expenses) {
    const last = groups.at(-1);
    if (last?.date === e.date) {
      last.data.push(e);
      last.cents += e.amountCents;
    } else {
      groups.push({ date: e.date, cents: e.amountCents, data: [e] });
    }
  }
  return groups;
}

/** Totals for `count` months ending at `lastMonth`, oldest first, including empty months. */
export function monthlyTotals(expenses: Expense[], lastMonth: string, count: number) {
  const totals = new Map<string, number>();
  for (let i = count - 1; i >= 0; i--) totals.set(addMonths(lastMonth, -i), 0);
  for (const e of expenses) {
    const month = monthOf(e.date);
    const current = totals.get(month);
    if (current !== undefined) totals.set(month, current + e.amountCents);
  }
  return [...totals].map(([month, cents]) => ({ month, cents }));
}

/**
 * Difference from the month before. While a month is still running it is compared with the same
 * days of the previous month, so the 5th isn't compared with a full month.
 * Returns null when there is nothing to compare with.
 */
export function changeFromPreviousMonth(expenses: Expense[], monthKey: string, today: string) {
  // On its last day a month is complete, so compare in full (28 days against 31, say).
  const partial = monthKey === monthOf(today) && dayOfMonth(today) < daysInMonth(monthKey);
  let previous = inMonth(expenses, addMonths(monthKey, -1));
  if (previous.length === 0) return null;
  if (partial) {
    previous = previous.filter((e) => dayOfMonth(e.date) <= dayOfMonth(today));
  }
  return { cents: sum(inMonth(expenses, monthKey)) - sum(previous), partial };
}

export type BudgetStatus = {
  leftCents: number;
  /** Spent as a share of the budget; above 1 when over. */
  used: number;
  level: 'ok' | 'near' | 'over';
  daysLeft: number;
  /** What can be spent each remaining day, today included. */
  perDayCents: number;
};

export function budgetStatus(spent: number, budget: number, today: string): BudgetStatus {
  const leftCents = budget - spent;
  const used = spent / budget;
  const daysLeft = daysInMonth(monthOf(today)) - dayOfMonth(today) + 1;
  return {
    leftCents,
    used,
    level: used > 1 ? 'over' : used >= 0.85 ? 'near' : 'ok',
    daysLeft,
    perDayCents: Math.max(0, Math.floor(leftCents / daysLeft)),
  };
}

export function searchExpenses(
  expenses: Expense[],
  query: string,
  category: CategoryId | null
): Expense[] {
  const needle = query.trim().toLowerCase();
  return expenses.filter((e) => {
    if (category && e.category !== category) return false;
    if (!needle) return true;
    return (
      e.note.toLowerCase().includes(needle) ||
      getCategory(e.category).label.toLowerCase().includes(needle)
    );
  });
}
