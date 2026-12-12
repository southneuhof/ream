import { hasInjectionContext, inject, type InjectionKey } from 'vue'
import { formatCurrency, formatDate, formatDateTime, formatDelta, formatHour, formatLargeNumber, formatMonth, formatNumber, formatTime } from '@southneuhof/utilities/format'

type Formatter = (value: unknown) => unknown
export interface DisplayFormatterOptions {
  locale?: string
  currency?: string
  dictionary?: Readonly<Record<string, Readonly<Record<string, string>>>>
  formatters?: Readonly<Record<string, Formatter>>
}

export function createDisplayFormatters({ locale = 'id-ID', currency = 'IDR', dictionary = {}, formatters }: DisplayFormatterOptions = {}) {
  const builtIn: Record<string, Formatter> = {
    number: value => formatNumber(Number(value), locale),
    largeNumber: value => formatLargeNumber(Number(value), locale),
    currency: value => formatCurrency(Number(value), locale, currency),
    month: value => formatMonth(value instanceof Date ? value.toISOString() : String(value), undefined, locale),
    date: value => formatDate(value instanceof Date ? value.toISOString() : String(value), undefined, locale),
    time: value => formatTime(value instanceof Date ? value.toISOString() : String(value), undefined, locale),
    datetime: value => formatDateTime(value instanceof Date ? value.toISOString() : String(value), undefined, locale),
    hour: value => formatHour(String(value)),
    delta: value => formatDelta(Number(value)),
  }
  const entries = { ...builtIn, ...formatters }
  return {
    has: (key: string) => Object.hasOwn(entries, key) || Object.hasOwn(dictionary, key),
    format(key: string, value: unknown) {
      if (Object.hasOwn(entries, key)) return entries[key](value)
      const values = dictionary[key]
      const token = String(value)
      return values && Object.hasOwn(values, token) ? values[token] : value
    },
  }
}

export type DisplayFormatters = ReturnType<typeof createDisplayFormatters>
const defaults = createDisplayFormatters()
export const displayFormattersKey: InjectionKey<DisplayFormatters> = Symbol()
export const useDisplayFormatters = () => (hasInjectionContext() ? inject(displayFormattersKey, defaults) : defaults)
