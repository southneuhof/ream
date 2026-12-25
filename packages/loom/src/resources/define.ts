import type { RouteLocationRaw, RouteMap } from 'vue-router'
import { resourceOperations, type AccessAdapter, type CollectionLoadContext, type CollectionResult, type Label, type LabelDictionary, type Load, type LoadSignalContext, type MaybePromise, type RecordIdentity, type RecordIdentityValue, type RecordLoadContext } from '../contracts'
import type { CheckedDetailFieldEntry, DetailFieldEntry, DetailSection } from '../details'
import type { DisplayableValue, DisplayField, HasSharedDisplay } from '../display/resolveDisplay'
import type { DetailExportConfiguration, ListExportConfiguration } from '../exports/contracts'
import type { FormDraft, FormInput, FormSection, FormSubmitContext, FormValidatorDescriptor } from '../forms/contracts'
import type { QueryValues } from '../query/client'
import { normalizeQueryFilters, stableToken } from '../query/client'
import type { RawSchema, RawSchemaOutput } from '../schemas'
import type { CheckedTableColumnEntry, TableColumnEntry, TablePresentationOptions } from '../tables'

export interface Source<TContext extends LoadSignalContext, TResult, TQuery extends object = Record<string, unknown>> {
  readonly key: string
  readonly operation?: string
  readonly scope?: Readonly<Record<string, unknown>>
  readonly querySchema?: RawSchema<object, TQuery>
  readonly load: Load<TContext, TResult>
}

export function sourceScope(source?: Pick<Source<LoadSignalContext, unknown>, 'scope'>, scope?: Readonly<QueryValues>, defaults?: Readonly<QueryValues>) {
  return normalizeQueryFilters({ ...defaults, ...source?.scope, ...scope })
}

type RouteParams<TName extends keyof RouteMap> = RouteMap[TName]['paramsRaw']
type RequiredParams<TName extends keyof RouteMap> = {
  [K in keyof RouteParams<TName>]-?: undefined extends RouteParams<TName>[K] ? never : K
}[keyof RouteParams<TName>]
type ParamValue<T> = T extends (infer TItem)[] ? readonly TItem[] : T
export type ResourceRouteParams<TName extends keyof RouteMap> =
  { [K in RequiredParams<TName>]-?: ParamValue<RouteParams<TName>[K]> } &
  { [K in Exclude<keyof RouteParams<TName>, RequiredParams<TName>>]?: ParamValue<RouteParams<TName>[K]> }

type RouteName = Extract<keyof RouteMap, string>
type NamedRoute<TName extends RouteName, TParams> = { name: TName } & (RequiredParams<TName> extends never ? { params?: TParams } : { params: TParams })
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

export interface SharedField<R extends object> { label?: Label; display?: DisplayField<R>; input?: FormInput }
interface ResourceRead<R extends object, C extends object> {
  schema?: RawSchema<object, R>; scope?: Record<string, unknown>; context?: C; labels?: LabelDictionary; title?: string; description?: string
}

export interface ResourceListDeclaration<R extends object, Q extends object, C extends object>
  extends StaticPolicy, TablePresentationOptions<R, Q>, ResourceRead<R, C> {
  load: (context: CollectionLoadContext<Q>) => MaybePromise<CollectionResult<R>>
  columns: Fields<TableColumnEntry<R, C>>
  query?: Q
  createRoute?: RouteLocationRaw | false
  detailRoute?: RowRoute<R>
  updateRoute?: RowRoute<R>
}

export type ResourceDetailDeclaration<R extends object, I extends RecordIdentity, C extends object> = RowPolicy<R, I> & ResourceRead<R, C> & {
  load: (context: RecordLoadContext<I> & { id: I }) => MaybePromise<R | undefined>
  fields: Fields<DetailFieldEntry<R, C>>
  sections?: readonly DetailSection[]
  backTo?: RouteLocationRaw | false
  afterDeleteTo?: RouteLocationRaw | false
  updateRoute?: RowRoute<R>
}

export interface ResourceForm<R extends object, O extends object = never, TResult = Partial<R>> {
  schema: RawSchema<object, object>; fields: readonly string[] | object; labels?: LabelDictionary
  sections?: readonly FormSection[]; validators?: readonly FormValidatorDescriptor<never, never, never>[]
  submit: (output: O, scope: FormSubmitContext<never>) => MaybePromise<TResult>
  load?: (context: RecordLoadContext) => MaybePromise<object | undefined>
  context?: object; initialData?: object; disabled?: boolean; submitLabel?: string; submittingLabel?: string
}

interface FormPage<TResult> {
  title?: string; description?: string; backTo?: RouteLocationRaw | false
  defaultTo?: RouteLocationRaw | ((result: TResult) => RouteLocationRaw | undefined) | false
  successMessage?: string | false; invalidates?: readonly string[]
}

export type ResourceCreateDeclaration<R extends object, O extends object = never, TResult = Partial<R>> = ResourceForm<R, O, TResult> & StaticPolicy & FormPage<TResult>
export type ResourceUpdateDeclaration<R extends object, I extends RecordIdentity, C extends object, O extends object = never, TResult = Partial<R> | void> =
  Omit<ResourceForm<R, O, TResult>, 'load' | 'submit'> & RowPolicy<R, I> & FormPage<TResult> & {
    load: (context: RecordLoadContext<I> & { id: I }) => MaybePromise<R | undefined>
    toDraft?: (record: Readonly<R>, context: C) => FormDraft<object>
    submit: (output: O, scope: FormSubmitContext<never> & { id: I; original: Readonly<R> }) => MaybePromise<TResult>
  }
type SharedDisplayKeys<TShared> =
  string extends keyof TShared
    ? never
    : { [K in keyof TShared]: HasSharedDisplay<TShared[K]> extends true ? Extract<K, string> : never }[keyof TShared]
type DirectDisplayKey<TRecord extends object> =
  string extends keyof TRecord
    ? string
    : { [K in keyof TRecord]: Exclude<TRecord[K], null | undefined> extends DisplayableValue ? Extract<K, string> : never }[keyof TRecord]

type CheckedResourceColumns<TRecord extends object, TContext extends object, TShared> =
  | readonly (DirectDisplayKey<TRecord> | SharedDisplayKeys<TShared>)[]
  | ({
      [K in keyof TRecord]?: K extends SharedDisplayKeys<TShared>
        ? TableColumnEntry<TRecord, TContext>
        : CheckedTableColumnEntry<TRecord, K, TContext>
    } & Record<string, TableColumnEntry<TRecord, TContext>>)

type CheckedResourceDetailFields<TRecord extends object, TContext extends object, TShared> =
  | readonly (DirectDisplayKey<TRecord> | SharedDisplayKeys<TShared>)[]
  | ({
      [K in keyof TRecord]?: K extends SharedDisplayKeys<TShared>
        ? DetailFieldEntry<TRecord, TContext>
        : CheckedDetailFieldEntry<TRecord, K, TContext>
    } & Record<string, DetailFieldEntry<TRecord, TContext>>)

export type ResourceDeleteDeclaration<R extends object, I extends RecordIdentity> = RowPolicy<R, I> & {
  invalidates?: readonly string[]
  confirmTitle?: string | ((record: R) => string)
  confirmMessage?: string | ((record: R) => string)
  run: (record: R) => MaybePromise<unknown>
}

export type ResourceReadAction = Source<CollectionLoadContext<never>, CollectionResult<object>, object>
export type ResourceAction<R extends object, I extends RecordIdentity> = ResourceReadAction | ResourceCustomCommand<Callable, I, R>
export type ResourceCommands<A, I extends RecordIdentity, R extends object> = {
  [K in keyof A as A[K] extends { run: Callable } ? K : never]:
    A[K] extends { run: infer Run extends Callable } ? ResourceCustomHandle<Run, I, R> : never
}

export interface ResourceRouteRequirement {
  readonly name: string; readonly resourceKey: string; readonly operation: string; readonly permissions: readonly (string | null)[]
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
  readonly exports?: { list?: boolean | ListExportConfiguration<R, Q, C>; detail?: boolean | DetailExportConfiguration<R, C> }
  readonly routeAccess: readonly ResourceRouteRequirement[]
}

function isRecordIdentity(value: unknown): value is RecordIdentity {
  const scalar = (part: unknown): part is RecordIdentityValue => typeof part === 'string' || typeof part === 'number' && Number.isFinite(part)
  if (scalar(value)) return true
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const parts = Object.values(value)
  return parts.length > 0 && parts.every(scalar)
}

export function checkIdentityValue(resource: string, operation: string, value: unknown): asserts value is RecordIdentity {
  if (!isRecordIdentity(value)) throw new Error(`[loom] Resource "${resource}" identity "${operation}" is malformed.`)
}

export function resolveIdentity<TRecord, TId extends RecordIdentity>(resource: string, identity: (record: TRecord) => TId, record: TRecord, operation: string): TId {
  const id = identity(record)
  checkIdentityValue(resource, operation, id)
  return id
}

export const sameIdentity = (left: unknown, right: RecordIdentity): boolean => isRecordIdentity(left) && stableToken(left) === stableToken(right)

export function resourceFields<R extends object, T extends object>(
  shared: Readonly<Record<string, SharedField<R>>> | undefined,
  selection: readonly string[] | Readonly<Record<string, T>>,
  presetFor: (field: SharedField<R>) => T | undefined,
  labels?: LabelDictionary,
) {
  const entries: readonly (readonly [string, T | undefined])[] = Array.isArray(selection)
    ? selection.map((key: string) => [key, undefined] as const)
    : Object.entries(selection)
  return {
    labels: { ...Object.fromEntries(Object.entries(shared ?? {}).map(([key, field]) => [key, field.label])), ...labels },
    entries: Object.fromEntries(entries.map(([key, entry]) => {
      const field = shared?.[key]
      const preset = field && presetFor(field)
      return [key, typeof entry === 'function' || entry && 'cell' in Object(entry) ? entry : { ...preset, ...entry }]
    })),
  }
}

export function routeRequirement(resourceKey: string, operation: string, name: string, permission: string | null | readonly string[]): ResourceRouteRequirement {
  const permissions = permission === null || typeof permission === 'string' ? [permission] : [...new Set(permission)].sort()
  return { name, resourceKey, operation, permissions }
}

export function createResourceRouteAccess(resources: readonly { readonly routeAccess: readonly ResourceRouteRequirement[] }[]) {
  const routes = new Map<string, ResourceRouteRequirement>()
  for (const { routeAccess } of resources) {
    for (const requirement of routeAccess) {
      const existing = routes.get(requirement.name)
      if (existing && (existing.resourceKey !== requirement.resourceKey || existing.operation !== requirement.operation
        || existing.permissions.length !== requirement.permissions.length
        || existing.permissions.some((permission, index) => permission !== requirement.permissions[index]))) {
        throw new Error(`[loom] Route action conflict for "${requirement.name}".`)
      }
      routes.set(requirement.name, requirement)
    }
  }
  return (name: string, access: AccessAdapter): boolean | undefined => {
    const requirement = routes.get(name)
    if (!requirement) return undefined
    const { operation, permissions } = requirement
    return permissions.length > 0 && permissions.every(permission => access.allows({ operation, permission }))
  }
}

export function customAllowed<TRun extends (...args: never[]) => unknown, TIdentity extends RecordIdentity, TRecord extends object>(
  name: string, access: AccessAdapter, action: ResourceCustomCommand<TRun, TIdentity, TRecord>, args: Parameters<TRun>, record?: TRecord,
): boolean {
  const policy = typeof action.permission === 'function' ? action.permission(...args) : action.permission
  const required = policy === null || typeof policy === 'string' ? [policy] : policy
  if (!required.length || !required.every(permission => permission !== '' && access.allows({ operation: name, permission, ...(record && { record }) }))) return false
  if (record && Object.hasOwn(record, 'allowedOperations')) {
    const operations = Reflect.get(record, 'allowedOperations')
    if (!Array.isArray(operations) || !operations.every(code => typeof code === 'string' && code.length > 0) || !operations.includes(name)) return false
  }
  return action.visible?.({ record, access }) ?? true
}

export function defineResource<
  R extends object,
  I extends RecordIdentity,
  Q extends object = Record<string, unknown>,
  C extends object = Record<string, unknown>,
  const A extends Record<string, ResourceAction<R, I>> = {},
  Create extends RawSchema<object, object> = RawSchema<object, object>,
  Update extends RawSchema<object, object> = RawSchema<object, object>,
  const F extends Readonly<Record<string, SharedField<NoInfer<R>>>> = {},
  D extends object = R,
>(
  definition: {
    readonly key: string
    readonly identity: (record: R) => I
    readonly fields?: F
    readonly list?: Omit<ResourceListDeclaration<NoInfer<R>, Q, C>, 'columns'> & {
      columns: CheckedResourceColumns<NoInfer<R>, NoInfer<C>, NoInfer<F>>
    }
    readonly detail?: Omit<ResourceDetailDeclaration<NoInfer<D>, NoInfer<I>, C>, 'load' | 'fields'> & {
      load: (context: RecordLoadContext<NoInfer<I>> & { id: NoInfer<I> }) => MaybePromise<D | undefined>
      fields: CheckedResourceDetailFields<NoInfer<D>, NoInfer<C>, NoInfer<F>>
    }
    readonly create?: ResourceCreateDeclaration<NoInfer<R>, NoInfer<RawSchemaOutput<Create>>, Partial<NoInfer<R>> | Partial<NoInfer<D>>> & { schema: Create }
    readonly update?: ResourceUpdateDeclaration<NoInfer<D>, NoInfer<I>, C, NoInfer<RawSchemaOutput<Update>>, Partial<NoInfer<R>> | Partial<NoInfer<D>> | void> & { schema: Update }
    readonly delete?: ResourceDeleteDeclaration<NoInfer<R>, NoInfer<I>>
    readonly actions?: A & Record<string, ResourceAction<NoInfer<R>, NoInfer<I>>>
    readonly exports?: { list?: boolean | ListExportConfiguration<NoInfer<R>, Q, C>; detail?: boolean | DetailExportConfiguration<NoInfer<R>, C> }
  },
): Resource<R, I, Q, C, A, RawSchemaOutput<Create>, RawSchemaOutput<Update>> {
  const routeAccess = resourceOperations.flatMap(operation => {
    const entry = definition[operation]
    return entry?.route ? [routeRequirement(definition.key, operation, entry.route.name, entry.permission)] : []
  })
  for (const [name, action] of Object.entries(definition.actions ?? {})) {
    if ('run' in action && action.route) {
      const permission = typeof action.permission === 'function' ? action.routePermission! : action.permission
      routeAccess.push(routeRequirement(definition.key, name, action.route.name, permission))
    }
  }
  return { ...definition, routeAccess } as unknown as Resource<R, I, Q, C, A, RawSchemaOutput<Create>, RawSchemaOutput<Update>>
}
