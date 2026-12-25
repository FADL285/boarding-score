/** Latin digits in both languages. */
export function useFormats() {
  const { locale } = useI18n()
  const tag = computed(() => locale.value === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')
  const date = (at: number): string => new Intl.DateTimeFormat(tag.value, { dateStyle: 'long' }).format(at)
  return {
    years: (value: number): string => new Intl.NumberFormat(tag.value, { style: 'unit', unit: 'year', unitDisplay: 'long' }).format(value),
    /** A moment as the visitor's own date, in words while it is recent. */
    ago: (at: number): string => {
      const [today, then] = [new Date(), new Date(at)].map(date => date.setHours(0, 0, 0, 0)) as [number, number]
      const days = Math.round((then - today) / 86_400_000)
      return days > -7 ? new Intl.RelativeTimeFormat(tag.value, { numeric: 'auto' }).format(days, 'day') : date(at)
    },
    date,
    day: (date: string): string => new Intl.DateTimeFormat(tag.value, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date)),
    amount: (value: number): string => new Intl.NumberFormat('en-GB').format(value),
    /** Isolated, so the currency code stays before the number inside Arabic text. */
    money: (value: number, currency: string): string =>
      `\u2066${currency} ${new Intl.NumberFormat('en-GB', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value)}\u2069`,
    /** Isolated, so the sign stays before the number inside Arabic text. */
    signed: (value: number): string => `\u2066${value > 0 ? '+' : ''}${value}\u2069`
  }
}
