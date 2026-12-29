import type { CategoryId } from '@/constants/categories';
import { categoryName } from '@/constants/categories';

import { addMonths, dayOfMonth, daysInMonth, monthOf } from './dates';
import type { Language } from './languages';
import type { Kind, Transaction } from './types';

export function ofKind(entries: Transaction[], kind: Kind): Transaction[] {
  return entries.filter((e) => e.kind === kind);
}

/** Adds amounts regardless of kind. Pick one kind first, or use `net`. */
export function sum(entries: Transaction[]): number {
  return entries.reduce((total, e) => total + e.amountCents, 0);
}

/** Income minus entries. */
export function net(entries: Transaction[]): number {
  return entries.reduce((t, e) => t + (e.kind === 'income' ? e.amountCents : -e.amountCents), 0);
}

export function inMonth(entries: Transaction[], monthKey: string): Transaction[] {
  return entries.filter((e) => monthOf(e.date) === monthKey);
}

export type CategoryTotal = { category: CategoryId; cents: number; count: number; share: number };

/** Largest first. `share` is 0–1 of the whole list. */
export function totalsByCategory(entries: Transaction[]): CategoryTotal[] {
  const total = sum(entries);
  const groups = new Map<CategoryId, { cents: number; count: number }>();
  for (const e of entries) {
    const group = groups.get(e.category) ?? { cents: 0, count: 0 };
    group.cents += e.amountCents;
    group.count += 1;
    groups.set(e.category, group);
  }
  return [...groups]
    .map(([category, g]) => ({ category, ...g, share: total === 0 ? 0 : g.cents / total }))
    .sort((a, b) => b.cents - a.cents);
}

export type DayGroup = { date: string; netCents: number; data: Transaction[] };

/** Expects newest-first input, which is how the store keeps it. */
export function groupByDay(entries: Transaction[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const e of entries) {
    const last = groups.at(-1);
    if (last?.date === e.date) last.data.push(e);
    else groups.push({ date: e.date, netCents: 0, data: [e] });
  }
  for (const group of groups) group.netCents = net(group.data);
  return groups;
}

/** Totals for `count` months ending at `lastMonth`, oldest first, including empty months. */
export function monthlyTotals(entries: Transaction[], lastMonth: string, count: number) {
  const totals = new Map<string, number>();
  for (let i = count - 1; i >= 0; i--) totals.set(addMonths(lastMonth, -i), 0);
  for (const e of entries) {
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
export function changeFromPreviousMonth(entries: Transaction[], monthKey: string, today: string) {
  // On its last day a month is complete, so compare in full (28 days against 31, say).
  const partial = monthKey === monthOf(today) && dayOfMonth(today) < daysInMonth(monthKey);
  let previous = inMonth(entries, addMonths(monthKey, -1));
  if (previous.length === 0) return null;
  if (partial) {
    previous = previous.filter((e) => dayOfMonth(e.date) <= dayOfMonth(today));
  }
  return { cents: sum(inMonth(entries, monthKey)) - sum(previous), partial };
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

/** `filter` is a category, or 'income' for everything that came in. */
export type Filter = CategoryId | 'income' | null;

export function searchTransactions(
  entries: Transaction[],
  query: string,
  filter: Filter,
  language: Language
): Transaction[] {
  const needle = query.trim().toLowerCase();
  return entries.filter((e) => {
    if (filter === 'income' ? e.kind !== 'income' : filter && e.category !== filter) return false;
    if (!needle) return true;
    return (
      e.note.toLowerCase().includes(needle) ||
      categoryName(e.category, language).toLowerCase().includes(needle)
    );
  });
}
