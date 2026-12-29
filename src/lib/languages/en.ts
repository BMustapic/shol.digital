import type { CategoryId } from '@/constants/categories';

import { dayOfMonth, fromDateKey, monthIndex } from '../dates';
import { plural } from './plural';

const LOCALE = 'en-GB';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]; // prettier-ignore
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const monthName = (key: string) => MONTHS[monthIndex(key)];
const weekday = (date: string) => WEEKDAYS[fromDateKey(date).getDay()];
const dayMonth = (date: string) => `${dayOfMonth(date)} ${monthName(date)}`;
const entries = (n: number) => `${n} ${plural(LOCALE, n, { one: 'entry', other: 'entries' })}`;
const changes = (n: number) => `${n} ${plural(LOCALE, n, { one: 'change', other: 'changes' })}`;

/** 1st, 2nd, 3rd, 4th, 11th, 21st… */
function ordinal(n: number): string {
  const teens = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teens ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
}

/** British English. Its type is the rule for every other language: a missing text is an error. */
export const en = {
  name: 'English',
  locale: LOCALE,

  // Dates arrive as "2026-03-09" and months as "2026-03".
  decimalSeparator: '.',
  percent: (n: number) => `${n}%`,
  monthName,
  monthShort: (key: string) => monthName(key).slice(0, 3),
  weekday,
  dayMonth,
  shortDayMonth: (date: string) => `${dayOfMonth(date)} ${monthName(date).slice(0, 3)}`,
  withYear: (text: string, key: string) => `${text} ${key.slice(0, 4)}`,
  numericDate: (date: string) => date.split('-').reverse().join('/'),
  today: 'Today',
  yesterday: 'Yesterday',
  tomorrow: 'Tomorrow',

  categories: {
    groceries: 'Groceries',
    eating_out: 'Eating out',
    transport: 'Transport',
    bills: 'Home & bills',
    shopping: 'Shopping',
    health: 'Health',
    entertainment: 'Fun',
    travel: 'Travel',
    other: 'Other',
    salary: 'Salary',
    side_work: 'Side work',
    benefits: 'Benefits',
    gift: 'Gift',
    refund: 'Refund',
    other_income: 'Other',
  } satisfies Record<CategoryId, string>,

  frequencies: {
    weekly: 'Weekly',
    biweekly: 'Every 2 weeks',
    monthly: 'Monthly',
    yearly: 'Yearly',
  },
  schedules: {
    weekly: (start: string) => `Every ${weekday(start)}`,
    biweekly: (start: string) => `Every second ${weekday(start)}`,
    monthly: (start: string) => {
      const day = dayOfMonth(start);
      return `Every month on the ${ordinal(day)}${day > 28 ? ' or the last day' : ''}`;
    },
    yearly: (start: string) => `Every year on ${dayMonth(start)}`,
  },

  tryAgain: 'Please try again.',
  recurring: 'Recurring',
  nothingYet: 'Nothing here yet',
  entries,

  tabs: {
    index: 'Home',
    transactions: 'Transactions',
    insights: 'Insights',
    settings: 'Settings',
  },

  home: {
    spentIn: (month: string) => `Spent in ${monthName(month)}`,
    setBudget: 'Set a monthly budget',
    left: (amount: string) => `${amount} left`,
    overBudget: (amount: string) => `${amount} over budget`,
    add: 'Add',
    budget: 'Budget',
    settingsHelp: 'Settings shows what to do.',
    empty: 'Tap Add to record your first expense or income.',
    seeAll: 'See all',
    soFar: (month: string) => `${monthName(month)} so far`,
    income: 'Income',
    spent: 'Spent',
    leftOver: 'Left over',
    shortfall: 'Spent more than came in',
    used: (percent: string) => `${percent} used`,
    spentOf: (spent: string, budget: string) => `${spent} spent of ${budget}`,
    leftForLastDay: (amount: string) => `${amount} left for the last day of the month`,
    /** Never for a single day. */
    perDay: (amount: string, days: number) => `${amount} a day for the next ${days} days`,
    budgetUsed: 'Budget used',
  },

  transactions: {
    add: 'Add entry',
    search: 'Search transactions',
    searchPlaceholder: 'Search',
    all: 'All',
    income: 'Income',
    empty: 'Tap + to record your first expense or income.',
    nothingFound: 'Nothing found',
    nothingFoundHelp: 'Try another word or category.',
    opensEntry: 'Opens this entry for editing',
  },

  insights: {
    kinds: { expense: 'Spending', income: 'Income' },
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    byCategory: 'By category',
    none: { expense: 'No expenses', income: 'No income' },
    nothingIn: (monthLabel: string) => `Nothing was recorded in ${monthLabel}.`,
    /** Compares with a whole month, or with the same days of it when `partial`. */
    change: (cents: number, amount: string, month: string, partial: boolean) => {
      const reference = `${partial ? 'at this point in' : 'in'} ${monthName(month)}`;
      if (cents === 0) return `Same as ${reference}`;
      return `${amount} ${cents > 0 ? 'more' : 'less'} than ${reference}`;
    },
  },

  entry: {
    kinds: { expense: 'Expense', income: 'Income' },
    new: { expense: 'New expense', income: 'New income' },
    edit: { expense: 'Edit expense', income: 'Edit income' },
    add: { expense: 'Add expense', income: 'Add income' },
    saveChanges: 'Save changes',
    delete: 'Delete entry',
    editTitle: 'Edit entry',
    notFound: 'Entry not found',
    notFoundHelp: 'It may have been deleted.',
    amount: 'Amount',
    amountIn: (label: string, currency: string) => `${label} in ${currency}`,
    enterAmount: 'Enter an amount',
    chooseCategory: 'Choose a category',
    chooseDate: 'Choose another date',
    date: 'Date',
    note: 'Note',
    addNote: 'Add a note',
    repeat: 'Repeat',
    once: 'Once',
    onlyThis: 'Changes on this screen affect only this entry.',
    editFuture: 'Edit all future ones',
    /** `due` entries are added at once. `next` is a day label. */
    repeatSummary: (schedule: string, due: number, next: string) =>
      due === 0
        ? `${schedule}. First: ${next}.`
        : `${schedule}. Adds ${entries(due)} now. Next: ${next}.`,
    saveFailed: 'Could not save the change',
  },

  undo: {
    deleted: 'Entry deleted',
    onlyThis: 'Only this one was deleted',
    undo: 'Undo',
    failed: 'Could not bring the entry back',
  },

  series: {
    add: 'Add recurring',
    empty: 'Nothing repeats yet',
    emptyHelp: 'Tap + to add rent, salary, subscriptions and anything else that comes back.',
    groups: { income: 'Income', expense: 'Expenses' },
    next: (date: string) => `Next: ${date}`,
    title: { income: 'Recurring income', expense: 'Recurring expense' },
    notFound: 'Not found',
    notFoundHelp: 'It may have been stopped.',
    stop: 'Stop repeating',
    stopQuestion: 'Stop repeating?',
    stopHelp: 'Entries that were already added stay. No new ones will be added.',
    nextOn: 'Next on',
    pastStay: (schedule: string) => `${schedule}. Past entries don’t change.`,
  },

  budget: {
    title: 'Monthly budget',
    notSet: 'Not set',
    remove: 'Remove budget',
    save: 'Save budget',
    help: 'The same amount applies to every month. Income doesn’t change it.',
    saveFailed: 'Could not save the budget',
  },

  settings: {
    appearance: 'Appearance',
    themes: { system: 'Device', light: 'Light', dark: 'Dark' },
    themeHelp: {
      system: 'Changes between light and dark with your device.',
      light: 'Always light, whatever your device uses.',
      dark: 'Always dark, whatever your device uses.',
    },
    language: 'Language',
    deviceLanguage: 'Device',
    languageHelp: 'Only for this phone. Also sets how dates and amounts are written.',
    noRecurring: 'None',
    export: 'Export as CSV',
    nothingToExport: 'Nothing to export',
    nothingToExportHelp: 'Add an expense or income first.',
    exportFailed: 'Export failed',
    exportFailedHelp: 'The file could not be saved. Please try again.',
    server: 'Home server',
    signedInAs: (name: string) => `You are signed in as ${name}.`,
    syncNow: 'Sync now',
  },

  sync: {
    syncing: 'Syncing…',
    synced: (time: string) => `Synced at ${time}.`,
    awayWithChanges: (pending: number) =>
      `${changes(pending)} will sync when you're on your home Wi-Fi.`,
    away: 'Not connected to your home Wi-Fi. Nothing is waiting to sync.',
    failed: (reason: string) => `Sync failed. ${reason}`,
    saved: (pending: number) => `${changes(pending)} saved on this phone.`,
  },

  /** By the code that the server sends. */
  serverErrors: {
    invalid_entry: 'The server refused an entry.',
    invalid_setting: 'The server refused a setting.',
    invalid_request: "The server didn't understand the app.",
    missing_name: 'Enter your name.',
    not_paired: 'This phone is not connected.',
    server_problem: 'The server had a problem.',
    too_many_codes: 'Too many wrong codes. Try again in 10 minutes.',
    wrong_code: 'That code is not right.',
  },
  unknownError: 'Something went wrong.',

  health: {
    dayAndTime: (date: string, time: string) => `${dayMonth(date)}, ${time}`,
    noBackup: 'No backup recorded yet.',
    lastBackup: (when: string) => `Last good backup: ${when}.`,
    asOf: (when: string) => `As of ${when}.`,
    warnings: {
      backup_failed: {
        title: 'The last backup failed',
        advice: 'On the laptop, run “systemctl status expense-tracker-backup” as root to see why.',
      },
      backup_old: {
        title: 'No recent backup',
        advice:
          'On the laptop, run “systemctl status expense-tracker-backup.timer” to check that the nightly backup is on.',
      },
      disk_low: {
        title: 'The laptop is running out of space',
        advice: "Delete files that you don't need from the laptop.",
      },
    },
  },

  welcome: {
    slogan: 'Your money. Your rules.',
    title: 'Connect this phone',
    intro: 'Everyone at home shares one list of expenses and income.',
    disconnected: 'This phone was disconnected. Everything you saved is still here.',
    install:
      'Add this page to your Home Screen first, then open it from there. On iPhone: Share, then Add to Home Screen. On Android: the ⋮ menu, then Install app.',
    name: 'Your name',
    code: 'Household code',
    codeHelp:
      'The 8-digit code was shown when the laptop was set up. To see it again, run “expense-tracker code” as root on the laptop.',
    connect: 'Connect',
    connecting: 'Connecting…',
    unreachable: "Can't reach the home server. Check that this phone is on your home Wi-Fi.",
  },

  close: 'Close',

  crash: {
    title: 'Something went wrong',
    help: 'Everything you saved is still on this phone.',
    retry: 'Try again',
  },
};
