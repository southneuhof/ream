import type { RouteLocationRaw, RouteMap } from 'vue-router'
import type { AccessAdapter, CollectionLoadContext, CollectionResult, MaybePromise, RecordIdentity, RecordLoadContext } from '../contracts'
import type { Label, LabelDictionary } from '../contracts/labels'
import type { DetailFieldEntry, DetailSection } from '../details/contracts'
import type { DisplayField } from '../display/contracts'
import type { DetailExportConfiguration, ListExportConfiguration } from '../exports/contracts'
import type { FormDraft, FormInput, FormSection, FormSubmitContext, FormValidatorDescriptor } from '../forms/contracts'
import type { RawSchema } from '../schemas/contracts'
import type { TableColumnEntry, TableFooterRow } from '../tables/contracts'
import type { ResourceRouteRequirement } from './access'
import type { Source } from './source'
import type { SourceGuard } from './sourceGuard'

type RouteParams<TName extends keyof RouteMap> = RouteMap[TName]['paramsRaw']
type RequiredParams<TName extends keyof RouteMap> = {
  [K in keyof RouteParams<TName>]-?: undefined extends RouteParams<TName>[K] ? never : K
}[keyof RouteParams<TName>]
type ParamValue<T> = T extends (infer TItem)[] ? readonly TItem[] : T
export type ResourceRouteParams<TName extends keyof RouteMap> =
  { [K in RequiredParams<TName>]-?: ParamValue<RouteParams<TName>[K]> } &
  { [K in Exclude<keyof RouteParams<TName>, RequiredParams<TName>>]?: ParamValue<RouteParams<TName>[K]> }

type RouteName = Extract<keyof RouteMap, string>
type NamedRoute<TName extends RouteName, TParams> = { name: TName } &
  (RequiredParams<TName> extends never ? { params?: TParams } : { params: TParams })
export type ResourceStaticRoute = { [K in RouteName]: NamedRoute<K, ResourceRouteParams<K>> }[RouteName]
export type ResourceRoute<TId extends RecordIdentity = RecordIdentity> = {
  [K in RouteName]: NamedRoute<K, ResourceRouteParams<K> | ((id: TId) => ResourceRouteParams<K>)>
}[RouteName]

export type ResourceBinding<TId extends RecordIdentity, TRecord extends object> = { id: TId; record?: TRecord }
export type ResourceIdentityFunction = (record: never) => RecordIdentity
export type ResourceIdentityValue<T extends ResourceIdentityFunction> = ReturnType<T>

export interface ResourceVisibility<TRecord extends object = Record<string, unknown>> {
  visible?: (context: { record?: TRecord; access: AccessAdapter }) => boolean
}

export type Callable = (...args: never[]) => unknown
type Result<T extends Callable> = Awaited<ReturnType<T>>
type Permission = string | null
export type ResourceRoutePermission = Permission | readonly [string, ...string[]]
type CommandPolicy = Permission | readonly string[]
export type ResourceCustomPermission<TRun extends Callable> = CommandPolicy | ((...args: Parameters<TRun>) => CommandPolicy)


export type ResourceCustomCommand<TRun extends Callable = Callable, TId extends RecordIdentity = RecordIdentity, TRecord extends object = Record<string, unknown>> =
  ResourceVisibility<TRecord> & { run: TRun; invalidates?: readonly string[] } & (
    | { permission: CommandPolicy; route?: ResourceRoute<TId>; routePermission?: never }
    | { permission: (...args: Parameters<TRun>) => CommandPolicy; route?: never; routePermission?: never }
    | { permission: (...args: Parameters<TRun>) => CommandPolicy; route: ResourceRoute<TId>; routePermission: ResourceRoutePermission }
  )

export type ResourceCustomContext<TRecord extends object = Record<string, unknown>> = { record: TRecord }
export type ResourceCustomHandle<TRun extends Callable, TId extends RecordIdentity, TRecord extends object, TRoute = ResourceRoute<TId>> = {
  can: (...args: Parameters<TRun>) => boolean
  run: (...args: Parameters<TRun>) => Promise<Result<TRun>>
  route?: TRoute
  withContext: (context: ResourceCustomContext<TRecord>) => ResourceCustomHandle<TRun, TId, TRecord, TRoute>
}


type RowPolicy<R extends object, I extends RecordIdentity> = ResourceVisibility<R> & { permission: Permission; route?: ResourceRoute<I> }
type StaticPolicy = { permission: Permission; route?: ResourceStaticRoute; visible?: (context: { access: AccessAdapter }) => boolean }
type RowRoute<R> = ((record: R) => RouteLocationRaw | undefined) | false
type Fields<T> = readonly string[] | Readonly<Record<string, T>>

export interface SharedField<R extends object> {
  label?: Label
  display?: DisplayField<R>
  input?: FormInput
}

export interface ResourceListDeclaration<R extends object, Q extends object, C extends object> extends StaticPolicy {
  load: (context: CollectionLoadContext<Q>) => MaybePromise<CollectionResult<R>>
  columns: Fields<TableColumnEntry<R, C>>
  schema?: RawSchema<object, R>
  querySchema?: RawSchema<object, Q>
  query?: Q
  scope?: Record<string, unknown>
  sourceGuard?: SourceGuard<R, CollectionLoadContext<Q>>
  context?: C
  labels?: LabelDictionary
  namespace?: string
  title?: string
  description?: string
  pagination?: 'auto' | 'always' | false
  pageSizeOptions?: readonly number[]
  defaultPageSize?: number
  density?: 'comfortable' | 'compact'
  minColumnWidth?: number
  maxColumnWidth?: number
  visibleColumns?: readonly string[]
  columnSizing?: Readonly<Record<string, number>>
  rowKey?: string | ((record: R) => string | number)
  footerRows?: readonly TableFooterRow[]
  reorderable?: boolean
  createRoute?: RouteLocationRaw | false
  detailRoute?: RowRoute<R>
  updateRoute?: RowRoute<R>
}

export type ResourceDetailDeclaration<R extends object, I extends RecordIdentity, C extends object> = RowPolicy<R, I> & {
  load: (context: RecordLoadContext<I> & { id: I }) => MaybePromise<R | undefined>
  fields: Fields<DetailFieldEntry<R, C>>
  schema?: RawSchema<object, R>
  scope?: Record<string, unknown>
  sourceGuard?: SourceGuard<R, RecordLoadContext>
  context?: C
  labels?: LabelDictionary
  sections?: readonly DetailSection[]
  title?: string
  description?: string
  backTo?: RouteLocationRaw | false
  afterDeleteTo?: RouteLocationRaw | false
  updateRoute?: RowRoute<R>
}

export interface ResourceForm<R extends object, O extends object = never> {
  schema: RawSchema<object, object>
  fields: readonly string[] | object
  labels?: LabelDictionary
  sections?: readonly FormSection[]
  validators?: readonly FormValidatorDescriptor<never, never, never>[]
  submit: (output: O, scope: FormSubmitContext<never>) => MaybePromise<R>
  load?: (context: RecordLoadContext) => MaybePromise<object | undefined>
  context?: object
  initialData?: object
  disabled?: boolean
  submitLabel?: string
  submittingLabel?: string
}

interface FormPage<R extends object> {
  title?: string
  description?: string
  backTo?: RouteLocationRaw | false
  defaultTo?: RouteLocationRaw | ((result: R) => RouteLocationRaw | undefined) | false
  successMessage?: string | false
  invalidates?: readonly string[]
}

export type ResourceCreateDeclaration<R extends object, O extends object = never> = ResourceForm<R, O> & StaticPolicy & FormPage<R>

export type ResourceUpdateDeclaration<R extends object, I extends RecordIdentity, C extends object, O extends object = never> =
  Omit<ResourceForm<R>, 'load' | 'submit'> & RowPolicy<R, I> & FormPage<R> & {
    load: (context: RecordLoadContext<I> & { id: I }) => MaybePromise<R | undefined>
    toDraft?: (record: Readonly<R>, context: C) => FormDraft<object>
    submit: (output: O, scope: FormSubmitContext<never> & { id: I; original: Readonly<R> }) => MaybePromise<R>
  }

export type ResourceDeleteDeclaration<R extends object, I extends RecordIdentity> = RowPolicy<R, I> & {
  invalidates?: readonly string[]
  run: (record: R) => MaybePromise<unknown>
}

export type ResourceReadAction = Source<CollectionLoadContext<never>, CollectionResult<object>, object>
export type ResourceAction<R extends object, I extends RecordIdentity> = ResourceReadAction | ResourceCustomCommand<Callable, I, R>
export type ResourceCommands<A, I extends RecordIdentity, R extends object> = {
  [K in keyof A as A[K] extends { run: Callable } ? K : never]:
    A[K] extends { run: infer Run extends Callable } ? ResourceCustomHandle<Run, I, R> : never
}

export interface Resource<R extends object, I extends RecordIdentity = RecordIdentity, Q extends object = Record<string, unknown>, C extends object = Record<string, unknown>, A extends object = object, CreateOutput extends object = never, UpdateOutput extends object = never> {
  readonly key: string
  readonly identity: (record: R) => I
  readonly fields?: Readonly<Record<string, SharedField<R>>>
  readonly list?: ResourceListDeclaration<R, Q, C>
  readonly detail?: ResourceDetailDeclaration<R, I, C>
  readonly create?: ResourceCreateDeclaration<R, CreateOutput>
  readonly update?: ResourceUpdateDeclaration<R, I, C, UpdateOutput>
  readonly delete?: ResourceDeleteDeclaration<R, I>
  readonly actions?: A
  readonly exports?: {
    list?: boolean | ListExportConfiguration<R, Q, C>
    detail?: boolean | DetailExportConfiguration<R, C>
  }
  readonly routeAccess: readonly ResourceRouteRequirement[]
}
