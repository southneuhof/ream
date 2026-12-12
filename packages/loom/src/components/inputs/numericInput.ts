import { ref, watch, type Ref } from 'vue'
import type { TextInputConstraint } from './textInput.types'

const integer = /^\d+$/
const decimal = /^(?:\d+(?:\.\d*)?|\.\d+)$/
const signedDecimal = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/
const invalidNumber = 'Enter a valid number.'

function finiteNumber(value: string | undefined): number | null | undefined {
  if (value === '') return undefined
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function guardInput(event: Event, allows: (text: string) => boolean) {
  if ('inputType' in event && event.inputType === 'insertText' && 'data' in event
    && typeof event.data === 'string' && !allows(event.data)) event.preventDefault()
}

export function useConstrainedInput(
  model: Ref<string | number | undefined>,
  constraint: () => TextInputConstraint | undefined,
  reportError: (message: string | undefined) => void,
) {
  const text = ref(String(model.value ?? ''))
  const pattern = () => {
    switch (constraint()) {
      case 'integer': return integer
      case 'number':
      case 'decimal': return decimal
    }
  }

  function parse(value: string) {
    const numeric = pattern()
    if (!numeric) return value
    return finiteNumber(value === '' || numeric.test(value) ? value : undefined)
  }

  function updateText(value: string) {
    text.value = value
    const next = parse(value)
    if (next !== null) model.value = next
    if (pattern()) reportError(next === null ? invalidNumber : undefined)
  }

  watch(model, (value) => {
    if (text.value === String(value ?? '') || parse(text.value) === value) return
    text.value = String(value ?? '')
    if (pattern()) reportError(parse(text.value) === null ? invalidNumber : undefined)
  })

  function guard(event: Event) {
    switch (constraint()) {
      case 'integer':
      case 'integerString': return guardInput(event, (text) => /^\d*$/.test(text))
      case 'number':
      case 'decimal': return guardInput(event, (text) => /^[\d.]*$/.test(text))
      case 'text': return guardInput(event, (text) => /^[a-zA-Z\s]*$/.test(text))
    }
  }

  return { text, updateText, guard }
}

export function localizedNumber(locale: string) {
  const parts = new Intl.NumberFormat(locale).formatToParts(1234567890123.5)
  const group = parts.find((part) => part.type === 'group')?.value
  const decimal = parts.find((part) => part.type === 'decimal')?.value ?? '.'
  const groups = parts.filter((part) => part.type === 'integer')
  const primary = groups.at(-1)?.value.length
  const secondary = groups.at(-2)?.value.length ?? primary
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const separator = escape(decimal)
  const grouping = group ? escape(group) : ''
  const integer = grouping && primary && secondary
    ? `(?:\\d+|\\d{1,${secondary}}(?:${grouping}\\d{${secondary}})*${grouping}\\d{${primary}})`
    : '\\d+'
  const localized = new RegExp(`^-?(?:${integer}(?:${separator}\\d*)?|${separator}\\d+)$`)

  return {
    guard: (event: Event) => guardInput(event, (text) =>
      [...text].every((char) => /[\d.\-]/.test(char) || char === decimal || char === group)),
    parse(value: string) {
      if (localized.test(value)) {
        return finiteNumber((group ? value.split(group).join('') : value).replace(decimal, '.'))
      }
      return finiteNumber(value === '' || signedDecimal.test(value) ? value : undefined)
    },
    edit(value: number | null | undefined) {
      return value == null ? '' : String(value).replace('.', decimal)
    },
  }
}

export { invalidNumber }
