import type { PropType } from 'vue'
import { isValid, lightFormat, parseISO } from 'date-fns'
import { commonProps } from './commonprops'

export const datepickerTeleportProp = { type: [Boolean, String, Object] as PropType<boolean | string | HTMLElement>, default: true }
export const periodProps = { ...commonProps, locale: { type: String, default: 'en-US' }, inline: Boolean, defaultToCurrent: Boolean, placeholder: String, teleport: datepickerTeleportProp }

export function parseLocalDate(value: string | null | undefined): Date | undefined {
  if (!value) return undefined
  const parsed = parseISO(value)
  const date = isValid(parsed) ? parsed : new Date(value)
  return isValid(date) ? date : undefined
}

export const serializeLocalDate = (date: Date | undefined, format = 'yyyy-MM-dd'): string | undefined =>
  date && isValid(date) ? lightFormat(date, format) : undefined

export function formatTimeString(value: string): string {
  const pad = (part: number | undefined) => String(Number.isFinite(part) ? part : 0).padStart(2, '0')
  const [hours = 0, minutes = 0, seconds = 0] = value.split(':').map(Number)
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
}
