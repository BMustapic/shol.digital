import type { Language } from './languages';

const MAX_WHOLE_DIGITS = 9;

/** The same on every phone. Totals and budgets are in this currency. */
export const HOUSEHOLD_CURRENCY = 'EUR';

export const CURRENCIES = [
  { code: 'EUR', name: 'Euro' },
  { code: 'USD', name: 'US dollar' },
  { code: 'GBP', name: 'British pound' },
  { code: 'CHF', name: 'Swiss franc' },
  { code: 'AUD', name: 'Australian dollar' },
  { code: 'BAM', name: 'Bosnian convertible mark' },
  { code: 'BRL', name: 'Brazilian real' },
  { code: 'CAD', name: 'Canadian dollar' },
  { code: 'CZK', name: 'Czech koruna' },
  { code: 'DKK', name: 'Danish krone' },
  { code: 'HUF', name: 'Hungarian forint' },
  { code: 'INR', name: 'Indian rupee' },
  { code: 'JPY', name: 'Japanese yen' },
  { code: 'NOK', name: 'Norwegian krone' },
  { code: 'PLN', name: 'Polish złoty' },
  { code: 'RON', name: 'Romanian leu' },
  { code: 'RSD', name: 'Serbian dinar' },
  { code: 'SEK', name: 'Swedish krona' },
  { code: 'TRY', name: 'Turkish lira' },
] as const;

export function currencyDecimals(currency: string): 0 | 2 {
  return currency === 'JPY' ? 0 : 2;
}

export function formatMoney(
  cents: number,
  currency: string,
  language: Language,
  options: { whole?: boolean } = {}
): string {
  const digits = options.whole ? 0 : currencyDecimals(currency);
  return new Intl.NumberFormat(language.locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(cents / 100);
}

/** Money in gets a plus; money out has no sign, as it is the usual case. */
export function formatSigned(cents: number, currency: string, language: Language): string {
  return `${cents > 0 ? '+' : ''}${formatMoney(Math.abs(cents), currency, language)}`;
}

/**
 * Splits "€1,284.50" into "€1,284" / ".50" / "" so the decimals can be drawn smaller.
 * Uses a pattern because formatToParts is not available on every phone's JS engine.
 */
export function splitMoney(formatted: string): { main: string; decimals: string; suffix: string } {
  const match = /^(.*\d)([.,]\d{2})(\D*)$/.exec(formatted);
  if (!match) return { main: formatted, decimals: '', suffix: '' };
  return { main: match[1], decimals: match[2], suffix: match[3] };
}

/** Cleans up what is typed into an amount field, keeping at most `decimals` decimals. */
export function sanitizeAmount(input: string, decimals: number): string {
  let text = input.replace(/[^\d.,]/g, '');

  // With both separators present ("1,234.56", "1.234,56") the last one is the decimal point.
  const lastDot = text.lastIndexOf('.');
  const lastComma = text.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    text = text.replaceAll(lastDot > lastComma ? ',' : '.', '');
  }

  const separator = /[.,]/.exec(text);
  const wholeRaw = separator ? text.slice(0, separator.index) : text;
  const whole = wholeRaw.replace(/^0+(?=\d)/, '').slice(0, MAX_WHOLE_DIGITS);
  if (!separator || decimals === 0) return whole;

  const fraction = text
    .slice(separator.index + 1)
    .replace(/\D/g, '')
    .slice(0, decimals);
  return `${whole || '0'}${separator[0]}${fraction}`;
}

/** Returns hundredths, or null when the text is not an amount above zero. */
export function parseAmount(text: string): number | null {
  const match = /^(\d+)(?:[.,](\d{0,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents > 0 ? cents : null;
}

/** The reverse of parseAmount, for pre-filling an edit field. */
export function amountToText(cents: number, decimals: number, language: Language): string {
  if (decimals === 0) return String(Math.round(cents / 100));
  const whole = Math.floor(cents / 100);
  const fraction = cents % 100;
  if (fraction === 0) return String(whole);
  return `${whole}${language.decimalSeparator}${String(fraction).padStart(2, '0')}`;
}
