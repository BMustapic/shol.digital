import type { SymbolViewProps } from 'expo-symbols';

export type SymbolName = Exclude<SymbolViewProps['name'], string>;

type CategoryDefinition = {
  id: string;
  label: string;
  icon: SymbolName;
  /** One step per theme: the same hue, tuned for each background. */
  color: { light: string; dark: string };
};

// The ids are stored on every phone and on the server, so rename labels freely but never ids.
export const CATEGORIES = [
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

export type Category = (typeof CATEGORIES)[number];
export type CategoryId = Category['id'];

const byId = new Map<string, Category>(CATEGORIES.map((c) => [c.id, c]));

/** Unknown ids fall back to "Other" so an old or damaged row can never crash a screen. */
export function getCategory(id: string): Category {
  return byId.get(id) ?? CATEGORIES[CATEGORIES.length - 1];
}
