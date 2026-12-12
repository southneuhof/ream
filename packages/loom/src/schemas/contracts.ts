import type { SchemaIssue } from '../contracts/results'

export interface RawSchema<TInput = unknown, TOutput = unknown> {
  readonly _input: TInput
  readonly _output: TOutput
  parseAsync: (input: unknown) => Promise<TOutput>
}

export type RawSchemaInput<TSchema extends RawSchema> = TSchema['_input']
export type RawSchemaOutput<TSchema extends RawSchema> = TSchema['_output']

export type SchemaParseResult<TOutput> =
  | { success: true; data: TOutput }
  | { success: false; issues: SchemaIssue[] }
