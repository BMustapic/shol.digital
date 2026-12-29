/** Picks the word for a number, such as "1 entry" and "2 entries". Always give `other`. */
export function plural(
  locale: string,
  n: number,
  forms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }
): string {
  return forms[new Intl.PluralRules(locale).select(n)] ?? forms.other;
}
