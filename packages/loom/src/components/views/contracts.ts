import type { QueryNamespace, QueryValues } from '../../query/contracts'
import type { RouteLocationAsPathGeneric, RouteLocationAsRelativeGeneric } from 'vue-router'
import type { FormProps } from '../../forms/props'
import type { ListExportConfiguration, DetailExportConfiguration, ExportControls } from '../../exports/contracts'
import type { DetailProps, TableProps } from '../core/contracts'
import type { FormDefinition, FormDraft, FormDraftSnapshot, FormSlots } from '../../forms/contracts'
import type { MaybePromise, RecordIdentity, RecordLoadContext } from '../../contracts/load'
import type { ResourceOperation } from '../../contracts/access'
import type { Resource } from '../../resources/operations'
import type { TreePresentationOptions } from '../core/contracts'
import type { SubmitError } from '../../contracts/results'

export type RouteTarget = string | RouteLocationAsRelativeGeneric | RouteLocationAsPathGeneric

export interface FormCompletion<TResult> {
  readonly destinations: (result: TResult, values: Readonly<Record<string, unknown>>, original?: object) => readonly RouteTarget[]
}

export interface AfterSubmitContext<TResult> {
  result: TResult
  defaultTo: RouteTarget | undefined
  navigate: (to: RouteTarget) => Promise<void>
  preventDefaultNavigation: () => void
}

export type FormViewProps<
  TInput extends object = Record<string, unknown>, TOutput extends object = Record<string, unknown>, TResult = unknown,
  TKeys extends string = Extract<keyof TInput, string>, TContext extends object = Readonly<Record<string, unknown>>, TFields extends object = {}, TRecord extends object = object, TId extends RecordIdentity = RecordIdentity,
> = {
  form?: FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>
  resource?: Resource<TRecord, TId, any, any>
  mode?: 'create' | 'edit'
  id?: TId
  scope?: Record<string, unknown>
  initialData?: FormDraft<TInput>
  context?: TContext
  disabled?: boolean
  beforeSubmit?: import('../../forms/props').BeforeSubmit<TInput, TOutput, TRecord>
  title?: string
  description?: string
  backTo?: RouteTarget | false
  defaultTo?: RouteTarget | ((result: TResult) => RouteTarget | undefined) | false
  completion?: FormCompletion<TResult>
  afterSubmit?: (context: AfterSubmitContext<TResult>) => MaybePromise<void>
  successMessage?: string | false
}

export type FormViewSlots<
  TInput extends object, TOutput extends object, TResult, TKeys extends string = Extract<keyof TInput, string>,
  TContext extends object = Readonly<Record<string, unknown>>, TFields extends object = {},
> = FormSlots<TInput, TKeys, TOutput, TResult, TContext> & {
  saved?: (props: { readonly result: TResult; readonly values: Readonly<Record<string, unknown>>; readonly retryNavigation: () => Promise<void> }) => unknown
  header?: () => unknown
  controls?: () => unknown
  body?: (props: { readonly form: FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields> }) => unknown
  footer?: (props: { readonly draft: FormDraftSnapshot<TInput> | undefined }) => unknown
}

export type ListFilters<
  TQuery extends object = Record<string, unknown>,
  TInput extends object = Partial<TQuery>,
  TContext extends object = Readonly<Record<string, unknown>>,
  TOutput extends Partial<TQuery> = Partial<TQuery>,
> = Omit<
  FormDefinition<TInput, TOutput, unknown, Extract<keyof TInput, string>, TContext>,
  'submit'
> & {
  submit?: never
  queryKeys: readonly (keyof TQuery extends never ? string : Extract<keyof TQuery, string>)[]
  toDraft: (query: Readonly<QueryValues>) => FormDraft<TInput>
  defaults?: FormDraft<TInput>
  inlineKeys?: readonly Extract<keyof TInput, string>[]
  label?: string
  resetLabel?: string
}

export interface ListViewActions<TRecord extends object = Record<string, unknown>> {
  createRoute?: RouteTarget | false
  detailRoute?: ((record: TRecord) => RouteTarget | undefined) | false
  updateRoute?: ((record: TRecord) => RouteTarget | undefined) | false
  can?: (operation: ResourceOperation, record?: TRecord) => boolean
  deleteRecord?: (record: TRecord) => Promise<unknown>
  recordIdentity?: (record: TRecord) => RecordIdentity
}

export type ListViewDeleteState = Readonly<{
  disabled: boolean
  pending: boolean
  error?: Readonly<SubmitError>
  refreshing?: boolean
  refresh?: () => Promise<void>
}>

export type ListViewSlotActions<TRecord extends object = Record<string, unknown>> = Omit<ListViewActions<TRecord>, 'recordIdentity'> & {
  deleteState: (record: TRecord) => ListViewDeleteState
}

export interface ListFilterFieldOption {
  readonly id: string
  readonly label: string
}

export interface ListFilterField<TValue = unknown> {
  readonly key: string
  readonly label: string
  readonly value: TValue | undefined
  readonly setValue: (value: TValue | undefined) => void
  readonly error: string | undefined
  readonly touched: boolean
  readonly props: Readonly<Record<string, unknown>>
  readonly input: Readonly<Record<string, unknown>>
  readonly options: readonly ListFilterFieldOption[]
}

export type ListViewFilterControls = 'auto' | 'slot'
export type ListViewBodyVariant = 'card' | 'plain'

export type ListViewProps<
  TRecord extends object = Record<string, unknown>,
  TQuery extends object = Record<string, unknown>,
  TFilterInput extends object = Partial<TQuery>,
  TContext extends object = Readonly<Record<string, unknown>>,
  TId extends RecordIdentity = RecordIdentity,
  TFilterOutput extends Partial<TQuery> = Partial<TQuery>,
> = {
  title?: string
  description?: string
  actionLabels?: Partial<Record<'create' | 'view' | 'edit' | 'delete', string>>
  filters?: ListFilters<TQuery, TFilterInput, TContext, TFilterOutput>
  filterControls?: ListViewFilterControls
  bodyVariant?: ListViewBodyVariant
  exportAccess?: (record?: TRecord) => boolean
  export?: ListExportConfiguration<TRecord, TQuery, TContext> | boolean
  table?: TableProps<TRecord, TQuery, TContext>
  resource?: Resource<TRecord, TId, TQuery, TContext>
  scope?: Record<string, unknown>
  namespace?: QueryNamespace
  context?: TContext
  query?: TQuery
  columnControls?: boolean
  tree?: TreePresentationOptions<TRecord> & { expandOnSearch?: boolean }
} & ListViewActions<TRecord> & (
  | Required<Pick<ListViewActions<TRecord>, 'deleteRecord' | 'recordIdentity'>>
  | { deleteRecord?: undefined; recordIdentity?: never }
)

export type DetailViewActions<TRecord extends object = Record<string, unknown>> =
  Omit<ListViewActions<TRecord>, 'createRoute' | 'detailRoute'> & {
    afterDeleteTo?: RouteTarget | false
  }

export type DetailViewReadyProps<TRecord extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>> = {
  record: TRecord
  exportControls?: ExportControls
  detail: Omit<DetailProps<TRecord, TContext>, 'load' | 'source' | 'data'> & { data: TRecord }
}

export type DetailViewControls<TRecord extends object = Record<string, unknown>> = Pick<DetailViewActions<TRecord>, 'can' | 'deleteRecord'> & {
  record?: TRecord
  loading: boolean
  error?: SubmitError
  refresh: () => Promise<void>
  exportControls?: ExportControls
  updateTarget?: RouteTarget
  deleteState?: ListViewDeleteState
}

export type DetailViewProps<TRecord extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>, TId extends RecordIdentity = RecordIdentity> = {
  detail?: DetailProps<TRecord, TContext>
  resource?: Resource<TRecord, TId, any, TContext>
  id?: TId
  scope?: Record<string, unknown>
  context?: TContext
  exportAccess?: (record?: TRecord) => boolean
  export?: DetailExportConfiguration<TRecord, TContext> | boolean
  title?: string
  description?: string
  actionLabels?: Partial<Record<'edit' | 'delete', string>>
  backTo?: RouteTarget | false
} & DetailViewActions<TRecord>
