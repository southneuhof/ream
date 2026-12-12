import { beforeEach, describe, expect, it, vi } from 'vitest'

let parser: typeof import('../parse')

describe('parse utilities', () => {
  beforeEach(async () => {
    vi.resetModules()
    parser = await import('../parse')
  })

  it('formats built-in formatter keys by default', () => {
    expect(parser.parse('number', 1234)).toBe('1.234')
    expect(parser.parse('delta', 3)).toBe('+3.00%')
    expect(parser.parse('hour', '2026-05-14 09:30')).toBe('09:30')
  })

  it('reports configured formatter keys without accepting dictionary keys', () => {
    parser.configureParser({
      dictionary: { status: { active: 'Active' } },
      formatters: { compact: (value) => String(value) },
    })

    expect(parser.hasFormatter('number')).toBe(true)
    expect(parser.hasFormatter('compact')).toBe(true)
    expect(parser.hasFormatter('status')).toBe(false)
    expect(parser.hasFormatter('missing')).toBe(false)
  })

  it('configures dictionary values for the shared parser', () => {
    parser.configureParser({
      dictionary: {
        active: {
          Y: 'Aktif',
          N: 'Nonaktif',
        },
      },
    })

    expect(parser.parse('active', 'Y')).toBe('Aktif')
  })

  it('allows app formatter overrides to replace default formatter behavior', () => {
    parser.configureParser({
      formatters: {
        number: (value) => `custom:${value}`,
      },
    })

    expect(parser.parse('number', 12)).toBe('custom:12')
  })

  it('falls back to dictionary values for unknown formatter keys', () => {
    parser.configureParser({
      dictionary: {
        status: {
          pending: 'Pending',
          hidden: '',
        },
      },
    })

    expect(parser.parse('status', 'pending')).toBe('Pending')
    expect(parser.parse('status', 'hidden')).toBe('')
    expect(parser.parse('status', 'toString')).toBe('toString')
    expect(parser.parse('toString', 'raw')).toBe('raw')
  })

  it('returns raw values for unknown keys without dictionary matches', () => {
    expect(parser.parse('missing', 'raw')).toBe('raw')
  })

  it('rebinds built-in formatters when locale and currency are configured', () => {
    parser.configureParser({ locale: 'en-US', currency: 'USD' })

    expect(parser.parse('number', 1234.5)).toBe('1,234.5')
    expect(parser.parse('currency', 182.5)).toBe('$182.50')
    expect(parser.parse('date', '2026-11-24')).toBe('November 24, 2026')
  })
})
