import { describe, expect, it } from 'vitest'
import { createDisplayFormatters } from '../formatters'
import { resolveDisplayFields, resolveDisplayValue } from '../resolveDisplay'

describe('display resolution', () => {
  it('resolves ordered labels and reads joined relations without mutating the record', () => {
    const fields = resolveDisplayFields({
      surface: 'detail',
      entries: { displayName: { label: 'Preferred name' }, id: {} },
      labels: { displayName: 'Name', id: 'Identifier' },
    })
    expect(fields.map(({ key, label }) => [key, label])).toEqual([
      ['displayName', 'Preferred name'],
      ['id', 'Identifier'],
    ])

    const record = Object.freeze({
      id: 'u1',
      roles: Object.freeze([Object.freeze({ id: 'r1', name: 'Admin' }), Object.freeze({ id: 'r2', name: 'Editor' })]),
    })
    const field = resolveDisplayFields<typeof record>({
      surface: 'table',
      entries: { roles: { read: (value) => value.roles.map((r) => r.name).join(', ') } },
    })[0]!
    expect(resolveDisplayValue(record, field)).toBe('Admin, Editor')
  })

  it('applies configured formatters, rejects unknown keys, and enforces explicit Date and object rules', () => {
    const formatters = createDisplayFormatters({
      formatters: {
        statusCaption: (value) => `Status: ${String(value)}`,
        identity: (value) => value,
      },
    })
    const formatted = resolveDisplayFields({ formatters, surface: 'table', entries: { status: { format: 'statusCaption' } } })[0]!
    expect(resolveDisplayValue({ status: 'active' }, formatted)).toBe('Status: active')
    expect(() => resolveDisplayFields({ surface: 'detail', entries: { status: { format: 'missing' } } }))
      .toThrow('must be a configured formatter; received "missing"')

    const dateField = resolveDisplayFields({ surface: 'table', entries: { createdAt: {} } })[0]!
    expect(() => resolveDisplayValue({ createdAt: new Date('2026-01-01T00:00:00Z') }, dateField))
      .toThrow('produced a Date; expected an explicit date format.')
    expect(resolveDisplayValue({ createdAt: '2026-01-01' }, dateField)).toBe('2026-01-01')

    const asset = { url: '/file.png' }
    const rawField = resolveDisplayFields({ surface: 'detail', entries: { asset: {} } })[0]!
    const identityField = resolveDisplayFields({ formatters, surface: 'detail', entries: { asset: { format: 'identity' } } })[0]!
    const rendererField = resolveDisplayFields({ surface: 'detail', entries: { asset: { renderer: 'assetPreview' } } })[0]!
    expect(() => resolveDisplayValue({ asset }, rawField)).toThrow('produced an object')
    expect(() => resolveDisplayValue({ asset }, identityField)).toThrow('produced an object')
    expect(() => resolveDisplayValue({ asset: [asset] }, rawField)).toThrow('produced an array')
    expect(resolveDisplayValue({ asset: ['probe-a', 'door-reed'] }, rawField)).toEqual(['probe-a', 'door-reed'])
    expect(resolveDisplayValue({ asset: [] }, rawField)).toEqual([])
    expect(resolveDisplayValue({ asset: null }, rawField)).toBeNull()
    expect(resolveDisplayValue({ asset }, rendererField)).toEqual(asset)
  })

  it('validates sortable keys against bound query schema keys', () => {
    const entry = { displayName: { read: (record: { name: string }) => record.name, sortable: true, sortKey: 'name' } }
    expect(() => resolveDisplayFields({ surface: 'table', entries: entry, recordKeys: ['name'], queryKeys: ['sort'] })).not.toThrow()
    expect(() => resolveDisplayFields({ surface: 'table', entries: entry, recordKeys: ['name'], queryKeys: ['sort'], querySortKeys: ['status'] }))
      .toThrow('must be a key in the bound query schema.')
    expect(() => resolveDisplayFields({ surface: 'table', entries: entry, recordKeys: ['name'], queryKeys: ['page'] }))
      .toThrow('must be a bound query schema with a sort key.')
  })
})
