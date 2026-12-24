/** Latin digits in both languages. */
export function useFormats() {
  const { locale } = useI18n()
  const tag = computed(() => locale.value === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')
  return {
    years: (value: number): string => new Intl.NumberFormat(tag.value, { style: 'unit', unit: 'year', unitDisplay: 'long' }).format(value),
    day: (date: string): string => new Intl.DateTimeFormat(tag.value, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date)),
    amount: (value: number): string => new Intl.NumberFormat('en-GB').format(value),
    /** Isolated, so the currency code stays before the number inside Arabic text. */
    money: (value: number, currency: string): string =>
      `\u2066${currency} ${new Intl.NumberFormat('en-GB', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value)}\u2069`,
    /** Isolated, so the sign stays before the number inside Arabic text. */
    signed: (value: number): string => `\u2066${value > 0 ? '+' : ''}${value}\u2069`
  }
}
