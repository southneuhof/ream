import { hasInjectionContext, inject, type InjectionKey } from 'vue'

type Formatter = (value: unknown) => unknown
export interface DisplayFormatterOptions {
  locale?: string
  currency?: string
  dictionary?: Readonly<Record<string, Readonly<Record<string, string>>>>
  formatters?: Readonly<Record<string, Formatter>>
}

function asDateInput(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value ?? '')
}

function formatDate(date: string, locale: string, options: Intl.DateTimeFormatOptions): string {
  if (!date) return '-'
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(date)
  return new Date(date).toLocaleDateString(locale, { ...(dateOnly ? { timeZone: 'UTC' } : {}), ...options })
}

export function createDisplayFormatters({ locale = 'en-US', currency = 'USD', dictionary = {}, formatters }: DisplayFormatterOptions = {}) {
  const num = (options: Intl.NumberFormatOptions) => (value: unknown) =>
    value != null ? new Intl.NumberFormat(locale, options).format(Number(value)) : '-'
  const builtIn: Record<string, Formatter> = {
    number: num({ style: 'decimal', maximumFractionDigits: 2 }),
    largeNumber: num({ notation: 'compact', maximumFractionDigits: 1 }),
    currency: num({ style: 'currency', currency }),
    month: value => formatDate(asDateInput(value), locale, { year: 'numeric', month: 'short' }),
    date: value => formatDate(asDateInput(value), locale, { year: 'numeric', month: 'long', day: 'numeric' }),
    time: value => {
      const date = asDateInput(value)
      return date ? new Date(date).toLocaleTimeString(locale, { hour: 'numeric', minute: 'numeric' }) : '-'
    },
    datetime: value => {
      const date = asDateInput(value)
      return date ? new Date(date).toLocaleString(locale, { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: 'numeric' }) : '-'
    },
    hour: value => {
      const parts = String(value ?? '').split(' ')
      return parts.length > 1 ? parts[1] : parts[0] || '-'
    },
    delta: value => {
      const n = Number(value || 0)
      return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`
    },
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
