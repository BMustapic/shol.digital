import type { SymbolViewProps } from 'expo-symbols';

import type { Kind } from '@/lib/types';

export type SymbolName = Exclude<SymbolViewProps['name'], string>;

type CategoryDefinition = {
  id: string;
  label: string;
  icon: SymbolName;
  /** One step per theme: the same hue, tuned for each background. */
  color: { light: string; dark: string };
};

// The ids are stored on every phone and on the server, so rename labels freely but never ids.
const EXPENSE_CATEGORIES = [
  {
    id: 'groceries',
    label: 'Groceries',
    icon: { ios: 'cart.fill', android: 'shopping_cart', web: 'shopping_cart' },
    color: { light: '#257de0', dark: '#338ced' },
  },
  {
    id: 'eating_out',
    label: 'Eating out',
    icon: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' },
    color: { light: '#f47230', dark: '#e76624' },
  },
  {
    id: 'transport',
    label: 'Transport',
    icon: { ios: 'car.fill', android: 'directions_car', web: 'directions_car' },
    color: { light: '#00b894', dark: '#00a888' },
  },
  {
    id: 'bills',
    label: 'Home & bills',
    icon: { ios: 'house.fill', android: 'home', web: 'home' },
    color: { light: '#f2a600', dark: '#d28e05' },
  },
  {
    id: 'shopping',
    label: 'Shopping',
    icon: { ios: 'bag.fill', android: 'shopping_bag', web: 'shopping_bag' },
    color: { light: '#ee7fac', dark: '#e24d8b' },
  },
  {
    id: 'health',
    label: 'Health',
    icon: { ios: 'heart.fill', android: 'favorite', web: 'favorite' },
    color: { light: '#008a17', dark: '#0aac23' },
  },
  {
    id: 'entertainment',
    label: 'Fun',
    icon: { ios: 'ticket.fill', android: 'confirmation_number', web: 'confirmation_number' },
    color: { light: '#6a4ce2', dark: '#9887ef' },
  },
  {
    id: 'travel',
    label: 'Travel',
    icon: { ios: 'airplane', android: 'flight', web: 'flight' },
    color: { light: '#ec4647', dark: '#eb6263' },
  },
  {
    id: 'other',
    label: 'Other',
    icon: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' },
    color: { light: '#7a828c', dark: '#7a828c' },
  },
] as const satisfies readonly CategoryDefinition[];

const INCOME_CATEGORIES = [
  {
    id: 'salary',
    label: 'Salary',
    icon: { ios: 'banknote.fill', android: 'payments', web: 'payments' },
    color: { light: '#008a17', dark: '#0aac23' },
  },
  {
    id: 'side_work',
    label: 'Side work',
    icon: { ios: 'briefcase.fill', android: 'work', web: 'work' },
    color: { light: '#257de0', dark: '#338ced' },
  },
  {
    id: 'benefits',
    label: 'Benefits',
    icon: { ios: 'building.columns.fill', android: 'account_balance', web: 'account_balance' },
    color: { light: '#6a4ce2', dark: '#9887ef' },
  },
  {
    id: 'gift',
    label: 'Gift',
    icon: { ios: 'gift.fill', android: 'redeem', web: 'redeem' },
    color: { light: '#ee7fac', dark: '#e24d8b' },
  },
  {
    id: 'refund',
    label: 'Refund',
    icon: { ios: 'arrow.uturn.backward', android: 'undo', web: 'undo' },
    color: { light: '#f47230', dark: '#e76624' },
  },
  {
    id: 'other_income',
    label: 'Other',
    icon: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' },
    color: { light: '#7a828c', dark: '#7a828c' },
  },
] as const satisfies readonly CategoryDefinition[];

export const CATEGORIES = { expense: EXPENSE_CATEGORIES, income: INCOME_CATEGORIES };

export type Category = (typeof CATEGORIES)[Kind][number];
export type CategoryId = Category['id'];

const byId = new Map<string, Category>(
  [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].map((c) => [c.id, c])
);
const OTHER = EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];

/** Unknown ids fall back to "Other" so an old or damaged row can never crash a screen. */
export function getCategory(id: string): Category {
  return byId.get(id) ?? OTHER;
}
