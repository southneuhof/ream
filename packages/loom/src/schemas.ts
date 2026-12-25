import { core, type ZodType } from 'zod'
import type { SchemaIssue } from './contracts'

export interface RawSchema<TInput = unknown, TOutput = unknown> {
  readonly _input: TInput
  readonly _output: TOutput
  parseAsync: (input: unknown) => Promise<TOutput>
}

export type RawSchemaInput<TSchema extends RawSchema> = TSchema['_input']
export type RawSchemaOutput<TSchema extends RawSchema> = TSchema['_output']
export type SchemaParseResult<TOutput> = { success: true; data: TOutput } | { success: false; issues: SchemaIssue[] }

type Definition = {
  type: string
  innerType?: Inspectable
  in?: Inspectable
  out?: Inspectable
  catchall?: Inspectable
  values?: readonly unknown[]
  entries?: Record<string, unknown>
  options?: readonly Inspectable[]
}
type Inspectable = RawSchema & { _def?: Definition; shape?: Record<string, Inspectable> }
const wrappers = new Set(['optional', 'nullable', 'default', 'catch', 'prefault', 'nonoptional', 'readonly'])
type Direction = 'in' | 'out' | 'required'

export interface SchemaRuntime<TOutput extends object> {
  readonly inputKeys: readonly string[]
  readonly requiredKeys: ReadonlySet<string>
  readonly parseAsync: (input: unknown) => Promise<SchemaParseResult<TOutput>>
}

function* schemaChain(schema: Inspectable, direction: Direction = 'in') {
  let current: Inspectable | undefined = schema
  while (current) {
    yield current
    const def: Definition | undefined = current._def
    current = def?.type === 'pipe'
      ? direction === 'out' || direction === 'required' && def.in?._def?.type === 'transform' ? def.out : def.in
      : def && wrappers.has(def.type) ? def.innerType : undefined
  }
}

function objectSchema(schema: Inspectable, direction?: Direction) {
  for (const current of schemaChain(schema, direction)) {
    if (current.shape) return { shape: current.shape, catchall: current._def?.catchall }
  }
}

function required(schema: Inspectable): boolean {
  for (const field of schemaChain(schema, 'required')) {
    if (field._def?.type === 'nonoptional') return true
    if (['optional', 'default', 'catch', 'prefault'].includes(field._def?.type ?? '')) return false
  }
  return true
}

function stringOptions(schema: Inspectable): string[] | undefined {
  let def: Definition | undefined
  for (const current of schemaChain(schema)) def = current._def
  if (def?.type === 'literal' && def.values?.every((value): value is string => typeof value === 'string')) return [...new Set(def.values)]
  if (def?.type === 'enum') {
    const values = Object.values(def.entries ?? {}).filter((value): value is string => typeof value === 'string')
    return values.length ? [...new Set(values)] : undefined
  }
  if (def?.type === 'union' && def.options) {
    const values = new Set<string>()
    for (const option of def.options) {
      const choices = stringOptions(option)
      if (choices?.length !== 1) return undefined
      values.add(choices[0])
    }
    return [...values]
  }
}

export function assertSafeFieldKey(key: PropertyKey, code = 'SURFACE_OPTION_INVALID'): void {
  if (typeof key !== 'string' || ['__proto__', 'prototype', 'constructor'].includes(key) || key !== '' && Number.isFinite(Number(key))) {
    throw new Error(`[loom][${code}] Form field key "${String(key)}" must be a named object property.`)
  }
}

export function createSchemaRuntime<TSchema extends RawSchema<object, object>>(schema: TSchema): SchemaRuntime<RawSchemaOutput<TSchema>> {
  const input = objectSchema(schema)
  if (!input) throw new Error('[loom][FORM_SCHEMA_INPUT_UNSUPPORTED] Form schema input must be a discoverable finite object.')
  if (input.catchall && input.catchall._def?.type !== 'never') {
    throw new Error('[loom][FORM_SCHEMA_INPUT_UNSUPPORTED] Form schema input must reject unknown object keys.')
  }
  const inputKeys = Object.keys(input.shape)
  for (const key of inputKeys) assertSafeFieldKey(key, 'FORM_SCHEMA_INPUT_UNSUPPORTED')
  const parse = schema.parseAsync.bind(schema) as (input: unknown, context: Parameters<ZodType['parseAsync']>[1]) => Promise<RawSchemaOutput<TSchema>>

  return {
    inputKeys,
    requiredKeys: new Set(inputKeys.filter(key => required(input.shape[key]))),
    async parseAsync(input) {
      try {
        const data = await parse(input, { error: issue => issue.input == null ? 'This field is required.' : undefined })
        return data && typeof data === 'object' && !Array.isArray(data)
          ? { success: true, data }
          : { success: false, issues: [{ path: [], message: 'Expected the schema to produce an object.' }] }
      } catch (error) {
        if (!(error instanceof core.$ZodError)) throw error
        return {
          success: false,
          issues: error.issues.map(({ path, message }) => ({ path: path.map(key => typeof key === 'symbol' ? String(key) : key), message })),
        }
      }
    },
  }
}

export const schemaSortValues = (schema: RawSchema): readonly string[] | undefined => {
  const field = objectSchema(schema)?.shape.sort
  return field && stringOptions(field)
}

export const schemaOutputKeys = (schema: RawSchema): readonly string[] | undefined => {
  const output = objectSchema(schema, 'out')
  return output && Object.getOwnPropertyNames(output.shape)
}
