import { describe, expect, it } from 'vitest'
import { z as z4 } from 'zod/v4'
import { createSchemaRuntime, schemaOutputKeys, schemaSortValues } from '../schemaRuntime'

describe('schema runtime', () => {
  it('discovers ordered input keys and required keys', () => {
    const schema = z4.object({
      requiredAmount: z4.number(),
      optionalAmount: z4.number().optional(),
      defaultAmount: z4.number().default(1),
      prefaultAmount: z4.number().prefault(2),
      caughtAmount: z4.number().catch(3),
    })
    const runtime = createSchemaRuntime(schema)

    expect(runtime.inputKeys).toEqual(['requiredAmount', 'optionalAmount', 'defaultAmount', 'prefaultAmount', 'caughtAmount'])
    expect([...runtime.requiredKeys]).toEqual(['requiredAmount'])
  })

  it('requires an optional field wrapped in nonoptional', async () => {
    const runtime = createSchemaRuntime(z4.object({
      name: z4.string().optional().nonoptional(),
      note: z4.string().optional(),
    }))
    expect([...runtime.requiredKeys]).toEqual(['name'])
    await expect(runtime.parseAsync({})).resolves.toMatchObject({ success: false, issues: [{ path: ['name'] }] })
    await expect(runtime.parseAsync({ name: 'Ada' })).resolves.toMatchObject({ success: true })
  })

  it('infers optionality through field-level preprocess schemas', () => {
    const optional = z4.preprocess((value) => (typeof value === 'string' ? value.trim() || null : value), z4.string().max(100).nullable().optional())
    const required = z4.preprocess((value) => (typeof value === 'string' ? value.trim() : value), z4.string().min(1))

    expect([...createSchemaRuntime(z4.object({ note: optional, code: required })).requiredKeys]).toEqual(['code'])
  })

  it('does not execute defaults or transforms during inspection', async () => {
    let defaultCalls = 0
    let transformCalls = 0
    const schema = z4.object({
      name: z4.string().default(() => {
        defaultCalls += 1
        return 'Ada'
      }),
      count: z4.string().transform((value) => {
        transformCalls += 1
        return Number(value)
      }),
    }).transform(({ name, count }) => ({ displayName: name, count }))

    const runtime = createSchemaRuntime(schema)

    expect(defaultCalls).toBe(0)
    expect(transformCalls).toBe(0)
    expect(runtime.inputKeys).toEqual(['name', 'count'])
    expect([...runtime.requiredKeys]).toEqual(['count'])
    await expect(runtime.parseAsync({ count: '4' })).resolves.toEqual({
      success: true,
      data: { displayName: 'Ada', count: 4 },
    })
    expect(defaultCalls).toBeGreaterThan(0)
    expect(transformCalls).toBeGreaterThan(0)
  })

  it('describes inspectable record output keys without running a top-level transform', () => {
    let transformCalls = 0
    const direct = z4.object({ id: z4.string(), joinedRoles: z4.array(z4.string()) })
    const transformed = direct.transform((record) => {
      transformCalls += 1
      return { name: record.id }
    })

    expect(schemaOutputKeys(direct)).toEqual(['id', 'joinedRoles'])
    expect(schemaOutputKeys(transformed)).toBeUndefined()
    expect(transformCalls).toBe(0)
  })

  it('parses async refinements and keeps nested issue paths', async () => {
    const schema = z4.object({
      profile: z4.object({
        email: z4.string().refine(async (value) => value.includes('@'), 'Invalid email'),
      }),
    })
    const runtime = createSchemaRuntime(schema)

    await expect(runtime.parseAsync({ profile: { email: 'invalid' } })).resolves.toMatchObject({
      success: false,
      issues: [{ path: ['profile', 'email'], message: 'Invalid email' }],
    })
    await expect(runtime.parseAsync({ profile: { email: 'ada@example.com' } })).resolves.toEqual({
      success: true,
      data: { profile: { email: 'ada@example.com' } },
    })
  })

  it('rejects schemas without finite discoverable object input', () => {
    expect(() => createSchemaRuntime(z4.union([z4.object({ name: z4.string() }), z4.object({ id: z4.string() })]))).toThrow(
      '[loom][FORM_SCHEMA_INPUT_UNSUPPORTED]',
    )
    expect(() => createSchemaRuntime(z4.preprocess((value) => value, z4.object({ name: z4.string() })))).toThrow(
      '[loom][FORM_SCHEMA_INPUT_UNSUPPORTED]',
    )
  })

  it('rejects pass-through and catch-all input objects', () => {
    expect(() => createSchemaRuntime(z4.object({ name: z4.string() }).loose())).toThrow(
      '[loom][FORM_SCHEMA_INPUT_UNSUPPORTED]',
    )
    expect(() => createSchemaRuntime(z4.object({ name: z4.string() }).catchall(z4.string()))).toThrow(
      '[loom][FORM_SCHEMA_INPUT_UNSUPPORTED]',
    )
  })

  it('reads finite sort choices without running transforms', () => {
    let transformCalls = 0
    const schema4 = z4.object({
      sort: z4.enum(['name', 'createdAt']).transform((value) => {
        transformCalls += 1
        return value
      }),
    })

    expect(schemaSortValues(schema4)).toEqual(['name', 'createdAt'])
    expect(transformCalls).toBe(0)
  })

  it.each(['1', '-1', '1.5', '1e2', '0x10'])('rejects numeric form keys such as %s', (key) => {
    expect(() => createSchemaRuntime(z4.object({ [key]: z4.string() }))).toThrow('FORM_SCHEMA_INPUT_UNSUPPORTED')
  })

  it('returns no finite sort choices for an unbounded sort field', () => {
    expect(schemaSortValues(z4.object({ sort: z4.string() }))).toBeUndefined()
  })
})
