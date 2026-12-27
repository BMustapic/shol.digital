import {
  amountToText,
  CURRENCIES,
  formatMoney,
  parseAmount,
  sanitizeAmount,
  splitMoney,
} from '../money';

test.each([
  ['12.50', '12.50'],
  ['12,5', '12,5'],
  ['12.', '12.'],
  ['.5', '0.5'],
  ['007', '7'],
  ['0', '0'],
  ['1.2.3', '1.23'],
  ['12.999', '12.99'],
  ['€ 1,234.56', '1234.56'],
  ['1.234,56', '1234,56'],
  ['abc', ''],
  ['12345678901', '123456789'],
])('sanitizeAmount(%s) → %s', (input, expected) => {
  expect(sanitizeAmount(input, 2)).toBe(expected);
});

test('currencies without decimals drop them', () => {
  expect(sanitizeAmount('1250.75', 0)).toBe('1250');
});

test.each([
  ['12.50', 1250],
  ['12,5', 1250],
  ['12.', 1200],
  ['0.07', 7],
  ['19.99', 1999],
  ['1.10', 110],
  ['0', null],
  ['', null],
  ['0.00', null],
])('parseAmount(%s) → %s', (input, expected) => {
  expect(parseAmount(input)).toBe(expected);
});

test('an amount survives the trip into the edit field and back', () => {
  for (const cents of [1, 10, 99, 100, 110, 1999, 123456789]) {
    expect(parseAmount(amountToText(cents, 2))).toBe(cents);
  }
});

test('formats by locale and splits off the decimals', () => {
  const en = formatMoney(128450, 'EUR', { locale: 'en-US' });
  expect(en).toBe('€1,284.50');
  expect(splitMoney(en)).toEqual({ main: '€1,284', decimals: '.50', suffix: '' });

  const hr = splitMoney(formatMoney(128450, 'EUR', { locale: 'hr-HR' }));
  expect(hr.main).toBe('1.284');
  expect(hr.decimals).toBe(',50');
  expect(hr.suffix.trim()).toBe('€');

  expect(splitMoney(formatMoney(123400, 'JPY', { locale: 'en-US' })).main).toBe('¥1,234');
});

test('every offered currency can be formatted', () => {
  for (const { code } of CURRENCIES) expect(formatMoney(12345, code)).toMatch(/12/);
});
