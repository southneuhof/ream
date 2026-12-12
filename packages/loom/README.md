# @southneuhof/loom

Loom provides Vue resources, page views, forms, tables, and detail displays.
The app owns routes, transport, workflow, and backend authorization. See the
[resource contract](../../docs/resource_system_overhaul/ARCHITECTURE.md) and
[public catalog](CATALOG.md).

## Framework setup

```ts
import { createResourceRouteAccess, createResourceRuntime, FrameworkPlugin } from '@southneuhof/loom'

const runtime = createResourceRuntime({ adapters, queryClient })
const evaluateRoute = createResourceRouteAccess([users])

app.use(FrameworkPlugin, { runtime, renderers: { display: appDisplayRenderers }, uiDefaults })
router.beforeResolve(to => {
  const allowed = typeof to.name === 'string'
    ? evaluateRoute(to.name, runtime.adapters.access)
    : undefined
  return allowed ?? appAllowsRoute(to)
})
```

Use one runtime per app. For direct installation, pass `adapters` in the
plugin options. Its `display` option takes `locale`, `currency`, `dictionary`,
and `formatters`. `createResourceRouteAccess` returns `undefined` for
unregistered routes. See [app setup](../../apps/web/src/framework/authenticated.ts)
and [guards](../../apps/web/src/router/guards.ts).

## Surface definitions

```ts
import { defineDetail, defineForm, defineTable } from '@southneuhof/loom'

const labels = { name: 'Name' }
const table = defineTable({ schema: userRecordSchema, labels, columns: { name: { sortable: true } } })
const detail = defineDetail({ schema: userRecordSchema, labels, fields: { name: {} } })
const form = defineForm({
  schema: createUserSchema,
  labels,
  fields: { name: { renderer: 'text' } },
  submit: userActions.create,
})
```

Pass definitions to `Table`, `Detail`, and `Form`. Tables and details can use
a typed record without a schema. Keep display maps independent and share
fragments by spread. Scalars render as text and nullish values as `-`. Supply
a format for dates and a display renderer or accessor for structured values.

Forms use strict input object schemas. Each field chooses its renderer and
flat component `props`, such as `load` or `namespace`. Choices and renderers
are explicit. Use a registered key or a typed Vue component. Custom controls
that fetch use `useLoader` for shared caching and errors. Its `enabled` governs
readiness. The control's `disabled` governs interaction.

## Resource binding

```ts
import { defineResource } from '@southneuhof/loom'

const users = defineResource({
  key: 'users',
  identity: (record: User) => record.id,
  fields: { name: { label: 'Name', input: { renderer: 'text' } } },
  list: { permission: 'view-users', route: { name: 'settings-users' }, load: loadUsers, columns: ['name'] },
  update: {
    permission: 'update-users',
    route: { name: 'settings-users-edit', params: id => ({ userId: id }) },
    load: loadUser,
    toDraft: ({ name }) => ({ name }),
    schema: updateUserSchema,
    fields: ['name'],
    submit: (output, { id }) => saveUser(id, output),
  },
})
```

Set an explicit permission string or `null`. Shared fields include `label`,
`display`, and `input`; select keys or override fields in each operation.
Update loads check identity and access and keep the original record for the
editor. `delete.run` receives the selected record for identity, policy, or
version. Deleted-record queries become stale without an immediate refetch.

```ts
const { commands } = useResource(users)
const command = commands.verify.withContext({ record })
if (command.can(payload)) await command.run(payload)
```

Call `useResource(resource)` in setup for commands, access, deletion, and
invalidation. A read `source` uses `{ key, load, operation?, scope?, querySchema? }`.
Set adapter `principalKey` for account or session cache partitioning. Cache
identity uses normalized requests. Collection queries use `page`, `pageSize`,
`search`, `sort`, and `order`. `CollectionResult` uses optional `meta`.

## Views and collections

```vue
<ListView :resource="users" />
<DetailView :resource="users" :id="id" />
<FormView :resource="users" mode="create" />
<FormView :resource="users" mode="edit" :id="id" :before-submit="confirmEdit" />
```

`beforeSubmit` receives `output`, `original`, and `draft`. Return false to
cancel. Use `<component :is="collection.rowActions" :record="record" />` in a
custom ready collection and pass the original resource record.

ListView shares one filter session between its popover and slots. In its
default body, controls wait for query initialization and cached defaults.
Loading and errors leave initialized controls available. See [filters](../../docs/resource_system_overhaul/ARCHITECTURE.md#72-filters).

```vue
<TableContent
  :schema="schema"
  :columns="columns"
  :records="records"
  :query="query"
  :loading="loading"
  :empty="empty"
  :tree="{ rowKey: 'key', children: node => node.children, treeColumn: 'name', expandedKeys }"
  @update:expanded-keys="expandedKeys = $event"
/>
```

Use ListView with `tree` for resource lists, TreeTable for a managed source,
and TableContent for preloaded records. Set `defaultExpandedKeys: 'all'` to
open branches as data arrives. ListView supports `tree.expandOnSearch` to
open each new set of search results. Clearing search restores the default.
The tree column stays visible. Set `:column-controls="false"` on ListView
when a custom collection has no configurable columns.

Expansion is local by default. Set `expandedKeys` to control it and
`tree.defaultExpandedKeys` for initial state. Exposed `expandAll`,
`collapseAll`, and `reveal(keys)` update branches. `reveal` opens ancestors.

Set `footerRows` on Table, TreeTable, or TableContent, or `list.footerRows`
on a resource. A `TableFooterRow` has a stable string or number `key`, with
`cells` by column or a `fullWidth` cell. Cells accept `text`, `render`,
and `colSpan`. Rows follow visible order and stay outside record actions.
`subtreeFooterRows({ record, index, tree })` places rows after the last
visible descendant. Use `density="compact"` for pointer padding. Touch uses
the default `comfortable` spacing.

## Form behavior

Use schema input for drafts and `toDraft` for records. Parse to output before
submit. Set input factories or `initialData` for draft defaults. Schema
defaults apply at parse time. Bind several schema keys through a field
binding. Form renders the label and BaseInput renders help and error.
`input:<key>` slots expose `setError` and `controlBindings`. Bind these to
the focusable custom control. Standard controls take effective disabled state
through their normal props.

`submit(output, scope)` gets parsed data and caller `context` in scope.
Use `submit({ run, confirm })` for alternate actions and `submit({ values })`
to add values for one attempt before visibility and validation. It leaves
the shown draft intact. TableInput inline mode uses `mode: 'inline'`,
`fields`, and `createRow` for row editing with parent validation. Loom owns
temporary identity, indexed errors, touched state, row changes, and focus.

A `postWrite: true` uncertainty blocks repeat save for the mounted resource
and record. Refresh, reset, edits, and schema changes do not clear it. An
identity change or fresh mount resets local state. A confirmed refresh
failure offers Retry refresh and clears the block on success. Retrying
navigation after a confirmed write repeats navigation only. Explicit
`defaultTo` precedes inferred detail or list targets. Use `afterSubmit`
or `defaultTo: false` for caller control. The footer receives `draft`, and
the saved slot receives result, parsed values, and `retryNavigation`.

Use one keyed `DialogForm` per record action. Bind `open` for external
coordination. Use `closeOnOutsideClick` and `closeOnEscape` to override default
dismissal on explicit need. Editor popups stay within the dialog and
headerless dialogs keep a close control.

## Assets

Stored file, image, camera, and drawing fields preserve canonical `AssetValue`
through load and edit. With `mode: 'file'` they store local `File` bytes. Read
bytes in the app submit action and check browser bytes and API text at their
own boundaries. The local mode needs no `adapters.assets`.

In either mode `transform(file, { signal })` returns a `File` before commit.
Asset mode defaults to `adapters.assets.upload`. An optional
`UploadOperation<AssetValue>` hook uses `(file, { destination, signal, onProgress })`.
The adapter still owns `read` and `preview`. Pending transforms and uploads
block form submit.

## Public entry points

| Package suffix | Exports |
|---|---|
| Base `@southneuhof/loom` | Framework, views, resources, surfaces, and inputs |
| `/assets` | Asset contracts and utilities |
| `/file-manager` | Optional file manager |
| `/renderers` | Renderer contracts and registries |
| `/inputs/rich-text` | Rich text and `richTextRenderer` |
| `/inputs/location` | Location inputs and `locationRenderers` |
| `/inputs/calendar-period` | Month/year inputs and `calendarPeriodRenderers` |
| `/inputs/media` | Color, drawing, icon, camera, and `mediaRenderers` |

Register opt-in maps in `FrameworkPlugin.renderers.form`. Use M3 controls
from `@southneuhof/loom-m3-vue`. See [migration](MIGRATION.md). List and
detail reports use Spool. See the [export guide](src/exports/README.md) for
PDF, XLSX, visible columns, report templates, and access.

## Executable examples

- [Form behavior](src/components/core/__tests__/form.spec.ts) and [browser validation](src/components/core/__tests__/Form.browser.spec.ts).
- [Local file submission](src/components/inputs/__tests__/FileInput.browser.spec.ts) and [input mode types](src/components/inputs/__type-tests__/input-model-modes.type-test.vue).
- [Editable rows](src/components/composites/__tests__/TableInput.browser.spec.ts).
- [App resource and views](../../apps/web/src/routes/%28authenticated%29/settings/users/users.resource.ts).

Run Loom and web type checks, web lint, and the selected
[module checks](../../.agents/skills/verify-carta-module/SKILL.md).
