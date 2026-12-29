import { categoryName } from '@/constants/categories';

import { en } from './languages/en';
import type { Transaction } from './types';

function cell(value: string): string {
  // A leading =, +, - or @ would run as a formula when the file is opened in Excel or Sheets.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Always in English, so files from two phones match. */
export function toCsv(entries: Transaction[], currency: string): string {
  const rows = entries.map((e) => [
    e.date,
    e.kind === 'income' ? 'Income' : 'Expense',
    (e.amountCents / 100).toFixed(2),
    currency,
    cell(categoryName(e.category, en)),
    cell(e.note),
    cell(e.addedBy),
  ]);
  return [['Date', 'Type', 'Amount', 'Currency', 'Category', 'Note', 'Added by'], ...rows]
    .map((row) => row.join(','))
    .join('\r\n')
    .concat('\r\n');
}
