import { describe, expect, it } from 'vitest'
import { collectionKey, isSameKey, recordKey, recordKeyPrefix, resourceKey, resourceOptionsKey, stableValue } from '../keys'

describe('query identities', () => {
  it('produces equal keys for equal logical inputs regardless of property order', () => {
    const first = collectionKey({ resource: 'roles', query: { page: 1, search: 'a' } })
    const second = collectionKey({ resource: 'roles', query: { search: 'a', page: 1 } })

    expect(isSameKey(first, second)).toBe(true)
  })

  it('shares the cache key for omitted and cleared collection filters', () => {
    const idle = collectionKey({ resource: 'roles', query: { page: 1 } })
    expect(collectionKey({ resource: 'roles', query: { page: 1, search: undefined } })).toEqual(idle)
    expect(collectionKey({ resource: 'roles', query: { page: 1, search: null } })).toEqual(idle)
    expect(collectionKey({ resource: 'roles', query: { page: 1, search: 'manager' } })).not.toEqual(idle)
  })

  it('separates two resources', () => {
    expect(isSameKey(collectionKey({ resource: 'roles' }), collectionKey({ resource: 'users' }))).toBe(false)
  })

  it('separates two record identities', () => {
    expect(isSameKey(recordKey({ resource: 'roles', id: 1, variant: 'display' }), recordKey({ resource: 'roles', id: 2, variant: 'display' }))).toBe(false)
    expect(isSameKey(recordKey({ resource: 'roles', id: '1', variant: 'display' }), recordKey({ resource: 'roles', id: 1, variant: 'display' }))).toBe(false)
  })

  it('separates two explicit table instances of one resource', () => {
    const active = collectionKey({ resource: 'users', namespace: 'assignees', query: { page: 1 } })
    const archived = collectionKey({ resource: 'users', namespace: 'archived', query: { page: 1 } })

    expect(isSameKey(active, archived)).toBe(false)
  })

  it('separates scoped collections of one resource', () => {
    const first = collectionKey({ resource: 'incident-actions', searchParameters: { incident_id: 1 } })
    const second = collectionKey({ resource: 'incident-actions', searchParameters: { incident_id: 2 } })

    expect(isSameKey(first, second)).toBe(false)
  })

  it('keeps every resource key under one invalidation prefix', () => {
    const prefix = resourceKey('roles')

    expect(collectionKey({ resource: 'roles' }).slice(0, prefix.length)).toEqual(prefix)
    expect(recordKey({ resource: 'roles', id: 1, variant: 'display' }).slice(0, prefix.length)).toEqual(prefix)
  })

  it('separates record variants and namespaces below one record prefix', () => {
    const identity = { resource: 'roles', id: 1 }
    const prefix = recordKeyPrefix(identity.resource, identity.id)
    const display = recordKey({ ...identity, variant: 'display', namespace: 'detail' })
    const form = recordKey({ ...identity, variant: 'form', namespace: 'detail' })
    const otherView = recordKey({ ...identity, variant: 'display', namespace: 'other-detail' })
    expect(display.slice(0, prefix.length)).toEqual(prefix)
    expect(form.slice(0, prefix.length)).toEqual(prefix)
    expect(otherView.slice(0, prefix.length)).toEqual(prefix)
    expect(display).not.toEqual(form)
    expect(display).not.toEqual(otherView)
  })

  it('separates collection pages and action names within an explicit option namespace', () => {
    const input = {
      resource: 'roles',
      operation: 'dataset',
      namespace: 'editor',
      searchParameters: { active: true },
    }
    const first = resourceOptionsKey({ ...input, query: { page: 1, pageSize: 5 } })
    expect(first).not.toEqual(resourceOptionsKey({ ...input, query: { page: 2, pageSize: 5 } }))
    expect(first).not.toEqual(resourceOptionsKey({ ...input, query: { page: 1, pageSize: 10 } }))
    expect(first).not.toEqual(resourceOptionsKey({ ...input, operation: 'assigned', query: { page: 1, pageSize: 5 } }))
  })

  it.each([collectionKey, resourceOptionsKey])('keeps query values separate from request parameters', (keyFor) => {
    const input = { resource: 'roles', namespace: 'editor' }
    expect(keyFor({ ...input, query: { active: true } })).not.toEqual(
      keyFor({ ...input, searchParameters: { active: true } }),
    )
  })

  it('serializes nested structures deterministically', () => {
    expect(JSON.stringify(stableValue({ b: 1, a: { d: [3, { f: 1, e: 2 }], c: 2 } }))).toBe(
      '{"a":{"c":2,"d":[3,{"e":2,"f":1}]},"b":1}',
    )
  })
})
