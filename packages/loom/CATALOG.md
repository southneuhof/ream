# Loom catalog

Generated from the public package exports. Run `pnpm run catalog:generate` to update.

## `@southneuhof/loom`

[Source exports](src/index.ts)

### Components

- `CheckboxGroupInput` ([src/components/inputs/CheckboxGroupInput.vue](src/components/inputs/CheckboxGroupInput.vue)) | props: `variant`, `...optionProps`, `...commonProps`, `modelValue`
- `CheckboxInput` ([src/components/inputs/CheckboxInput.vue](src/components/inputs/CheckboxInput.vue)) | props: `variant`, `onToggle`, `onActive`, `onDeactive`, `description`, `checked`, `static`, `...commonProps`, `modelValue`
- `ConfirmationDialog` ([src/components/composites/ConfirmationDialog.vue](src/components/composites/ConfirmationDialog.vue)) | props: `title`, `message`, `actions`, `onConfirm`, `onCancel`, `onSuccess`, `onError`, `disabled` | slots: `trigger`, `icon`, `title`, `description`
- `DateInput` ([src/components/inputs/DateInput.vue](src/components/inputs/DateInput.vue)) | props: `variant`, `placeholder`, `locale`, `inline`, `withTimePicker`, `defaultToCurrent`, `minDate`, `teleport`, `...commonProps`, `modelValue`
- `DateRangeInput` ([src/components/inputs/DateRangeInput.vue](src/components/inputs/DateRangeInput.vue)) | props: `variant`, `placeholder`, `locale`, `unit`, `inline`, `teleport`, `...commonProps`, `modelValue`
- `Detail` ([src/components/core/Detail.vue](src/components/core/Detail.vue)) | props: `DetailProps` | slots: `value:*`, `loading`, `error`, `empty`, `refresh-error`
- `DetailView` ([src/components/views/DetailView.vue](src/components/views/DetailView.vue)) | props: `DetailViewProps` | slots: `value:*`, `header`, `title`, `description`, `export-action`, `edit-action`, `delete-action`, `header-actions`, `loading`, `error`, `empty`, `refresh-error`, `body`
- `DialogForm` ([src/components/composites/DialogForm.vue](src/components/composites/DialogForm.vue)) | props: `onUpdate:modelValue`, `open` | emits: `update:modelValue`, `submitted`, `error`, `reset`, `open`, `close`
- `FileComponent` ([src/components/utils/FileComponent.vue](src/components/utils/FileComponent.vue)) | props: `filename`, `ext`, `url`, `asset`, `action`, `style`, `icon`
- `FileInput` ([src/components/inputs/FileInput.vue](src/components/inputs/FileInput.vue)) | props: `modelValue` | emits: `validation:touch`, `validation:error`
- `FilterPopover` ([src/components/views/ListFilterPopover.vue](src/components/views/ListFilterPopover.vue)) | props: `filters`, `query`, `session`, `sections`, `context`, `excludeKeys`, `activeCount`, `label`, `resetLabel`, `apply` | emits: `reset`, `apply`, `update:query`
- `Form` ([src/components/core/Form.vue](src/components/core/Form.vue)) | props: `FormProps` | emits: `update:modelValue`, `submitted`, `error`, `reset`
- `FormView` ([src/components/views/FormView.vue](src/components/views/FormView.vue)) | props: `FormViewProps` | emits: `submitted`, `error`
- `Icon` ([src/components/base/Icon.vue](src/components/base/Icon.vue)) | props: `fill`, `size`, `name`
- `IframePreviewDialog` ([src/components/composites/IframePreviewDialog.vue](src/components/composites/IframePreviewDialog.vue)) | props: `url`, `title` | slots: `trigger`, `title`
- `ImageInput` ([src/components/inputs/ImageInput.vue](src/components/inputs/ImageInput.vue)) | props: `modelValue` | emits: `validation:touch`, `validation:error`
- `ImagePreview` ([src/components/base/ImagePreview.vue](src/components/base/ImagePreview.vue)) | props: `imageURL`, `thumbnailURL`, `asset`, `images`, `assets`, `isOpen`, `square`, `disableControls`, `emptyIcon` | slots: `trigger`, `overlay-actions`, `thumbnail`, `empty`, `preview`, `caption`
- `ImagePreviewMulti` ([src/components/base/ImagePreviewMulti.vue](src/components/base/ImagePreviewMulti.vue)) | props: `images`, `assets`, `isOpen`, `disableControls` | slots: `trigger`, `overlay-actions`, `thumbnail`, `empty`, `preview`, `caption`
- `ListView` ([src/components/views/ListView.vue](src/components/views/ListView.vue)) | props: `ListViewProps` | slots: `cell:*`, `collection`, `row-view-action`, `row-edit-action`, `row-delete-action`, `header-actions`, `export-action`, `column-dialog`, `header`, `title`, `description`, `empty`, `footer`, `inline-filters`, `row-actions`, `above-body`, `toolbar`, `body` | emits: `update:query`, `export-error`, `update:expandedKeys`, `row-reorder`
- `Loader` ([src/components/base/Loader.vue](src/components/base/Loader.vue)) | props: `variant`, `size`, `contained`, `modelValue`, `max`, `label`, `class`
- `LoadingState` ([src/components/base/LoadingState.vue](src/components/base/LoadingState.vue)) | props: `size`, `label`, `class`
- `LookupInput` ([src/components/composites/form-inputs/LookupInput.vue](src/components/composites/form-inputs/LookupInput.vue)) | props: `modelValue` | emits: `validation:touch`
- `NumberInput` ([src/components/inputs/NumberInput.vue](src/components/inputs/NumberInput.vue)) | props: `variant`, `suffix`, `prefix`, `icon`, `placeholder`, `min`, `max`, `step`, `defaultValue`, `locale`, `currency`, `...commonProps`, `modelValue` | slots: `label`, `trailing`
- `PageHeader` ([src/components/views/PageHeader.vue](src/components/views/PageHeader.vue)) | props: `title`, `description`, `backTo`, `backLabel` | slots: `header`, `title`, `description`, `toolbar`, `header-actions`, `subbar`
- `PasswordInput` ([src/components/inputs/PasswordInput.vue](src/components/inputs/PasswordInput.vue)) | props: `modelValue` | slots: `label`
- `Radio` ([src/components/inputs/Radio.vue](src/components/inputs/Radio.vue)) | props: `checked`, `description`, `direction` | emits: `update:checked`
- `RadioGroupInput` ([src/components/inputs/RadioGroupInput.vue](src/components/inputs/RadioGroupInput.vue)) | props: `variant`, `direction`, `defaultValue`, `...optionProps`, `...commonProps`, `modelValue`
- `SearchBox` ([src/components/inputs/SearchBox.vue](src/components/inputs/SearchBox.vue)) | props: `debounced`, `placeholder`, `clearable`, `ariaLabel`, `aria-label`, `modelValue`
- `SelectInput` ([src/components/inputs/SelectInput.vue](src/components/inputs/SelectInput.vue)) | props: `variant`, `placeholder`, `defaultToFirst`, `multi`, `searchable`, `asWhole`, `onSelect`, `clearable`, `...optionProps`, `...commonProps`, `modelValue`
- `StatusChip` ([src/components/base/StatusChip.vue](src/components/base/StatusChip.vue)) | props: `color`, `variant`, `interactive`, `label`, `value`, `options`
- `SwitchInput` ([src/components/inputs/SwitchInput.vue](src/components/inputs/SwitchInput.vue)) | props: `onToggle`, `onActive`, `onDeactive`, `description`, `showIcons`, `...commonProps`, `modelValue`
- `Table` ([src/components/core/Table.vue](src/components/core/Table.vue)) | props: `TableProps`
- `TableContent` ([src/components/core/TableContent.vue](src/components/core/TableContent.vue)) | props: `tree` | slots: `*`
- `TableInput` ([src/components/composites/form-inputs/TableInput.vue](src/components/composites/form-inputs/TableInput.vue)) | props: `modelValue` | slots: `cell:*`, `add-action`, `table` | emits: `validation:touch`
- `TagInput` ([src/components/inputs/TagInput.vue](src/components/inputs/TagInput.vue)) | props: `variant`, `prefix`, `suffix`, `icon`, `placeholder`, `separator`, `validator`, `...commonProps`, `modelValue`
- `TextareaInput` ([src/components/inputs/TextareaInput.vue](src/components/inputs/TextareaInput.vue)) | props: `variant`, `placeholder`, `rows`, `...commonProps`, `modelValue` | slots: `trailing`
- `TextInput` ([src/components/inputs/TextInput.vue](src/components/inputs/TextInput.vue)) | props: `modelValue` | slots: `label`, `trailing`
- `TimeInput` ([src/components/inputs/TimeInput.vue](src/components/inputs/TimeInput.vue)) | props: `variant`, `placeholder`, `locale`, `defaultToCurrent`, `teleport`, `...commonProps`, `modelValue` | emits: `validation:touch`
- `Toast` ([src/components/base/Toast.vue](src/components/base/Toast.vue)) | props: `type`
- `TreeTable` ([src/components/core/TreeTable.vue](src/components/core/TreeTable.vue)) | props: `TreeTableProps`
- `ViewTabs` ([src/components/composites/ViewTabs.vue](src/components/composites/ViewTabs.vue)) | props: `ViewTabsProps` | emits: `update:modelValue`

### Functions and values

- `createFrameworkQueryClient` `({ retry = 1, ...defaults }: QueryRuntim…)` ([src/query/client.ts#L98](src/query/client.ts#L98))
- `createPageReadiness` `(element: HTMLElement)` ([src/query/client.ts#L143](src/query/client.ts#L143))
- `createResourceRouteAccess` `(resources: readonly { readonly routeAcc…)` ([src/resources/define.ts#L220](src/resources/define.ts#L220))
- `createResourceRuntime` `(options: { adapters?: FrameworkAdapters…)` ([src/runtime.ts#L86](src/runtime.ts#L86))
- `defaultDataAdapter` ([src/runtime.ts#L35](src/runtime.ts#L35))
- `defineDetail` `(definition: { schema: TSchema; fields:…)` ([src/details.ts#L46](src/details.ts#L46))
- `defineForm` `(definition: FormArg<S, F> & { submit: T…)` ([src/forms/defineForm.ts#L17](src/forms/defineForm.ts#L17))
- `defineResource` `(definition: { readonly key: string read…)` ([src/resources/define.ts#L254](src/resources/define.ts#L254))
- `defineTable` `(definition: { schema: TSchema; columns:…)` ([src/tables.ts#L91](src/tables.ts#L91))
- `FrameworkPlugin` ([src/plugin.ts#L21](src/plugin.ts#L21))
- `invalidateResourceData` `(client: QueryClient, { resource, id, outcome, related }: Res…, suppressFeedback = f…)` ([src/query/client.ts#L118](src/query/client.ts#L118))
- `isStandardRowOperation` `(operation: string)` ([src/contracts.ts#L6](src/contracts.ts#L6))
- `saveBlob` `(blob: Blob, filename: string)` ([src/exports/saveBlob.ts#L1](src/exports/saveBlob.ts#L1))
- `useAssetAdapter` `()` ([src/assets/index.ts#L27](src/assets/index.ts#L27))
- `useCollection` `(sourceGetter: () => CollectionSourceOpt…, options: UseCollectionOptions = {})` ([src/components/core/useCollection.ts#L19](src/components/core/useCollection.ts#L19))
- `useFrameworkQueryClient` ([src/index.ts#L22](src/index.ts#L22))
- `useLoader` `(options: LoaderOptions<TContext, TResul…)` ([src/query/loader.ts#L24](src/query/loader.ts#L24))
- `useNamespacedQuery` `(options: NamespacedQueryOptions)` ([src/query/namespace.ts#L36](src/query/namespace.ts#L36))
- `usePageReadiness` `()` ([src/query/client.ts#L190](src/query/client.ts#L190))
- `useRecord` `(sourceGetter: () => DetailProps<TRecord…)` ([src/components/core/useRecord.ts#L14](src/components/core/useRecord.ts#L14))
- `useResource` `(source: MaybeRefOrGetter<Resource<R, I,…)` ([src/resources/useResource.ts#L16](src/resources/useResource.ts#L16))
- `useResourceRuntime` `()` ([src/runtime.ts#L91](src/runtime.ts#L91))
- `WriteRefreshError` ([src/contracts.ts#L89](src/contracts.ts#L89))

### Types

`AccessAdapter`, `AccessRequest`, `AfterSubmitContext`, `AssetAdapter`, `AssetPreview`, `AssetValue`,
`BaseInputControlBindings`, `BeforeSubmit`, `BoundFormInput`, `CollectionLoadContext`, `CollectionMeta`, `CollectionQuery`,
`CollectionReader`, `CollectionResult`, `CollectionSlotProps`, `CollectionSourceOptions`, `ConfirmationDialogActions`, `Coordinate`,
`DataAdapter`, `DetailDefinition`, `DetailExportConfiguration`, `DetailField`, `DetailFieldContext`, `DetailFieldEntry`,
`DetailFieldsContext`, `DetailProps`, `DetailSection`, `DetailViewActions`, `DetailViewControls`, `DetailViewProps`,
`DetailViewReadyProps`, `DialogFormCloseContext`, `DialogFormCloseReason`, `DialogFormProps`, `DialogFormSlots`, `DisplayField`,
`DisplayFormatterOptions`, `DisplayRendererComponents`, `DisplayRendererKey`, `DisplayRendererProps`, `DisplayRendererRegistriesInput`, `DisplayValueConfiguration`,
`ExportControls`, `ExportDetailFieldEntry`, `ExportDownloadOption`, `ExportFormat`, `ExportOptions`, `ExportTableColumnEntry`,
`ExportValueConfiguration`, `FormActionSlotProps`, `FormBehavior`, `FormBehaviorContext`, `FormDefinition`, `FormDefinitionValidatorContext`,
`FormDefinitionValidatorResult`, `FormDraft`, `FormDraftSnapshot`, `FormExposed`, `FormFieldBinding`, `FormFieldContext`,
`FormFields`, `FormFieldsContext`, `FormInput`, `FormInputSlotField`, `FormInputSlotProps`, `FormProps`,
`FormRenderer`, `FormRendererComponents`, `FormRendererKey`, `FormRendererModelValue`, `FormRendererProps`, `FormRendererRegistriesInput`,
`FormSection`, `FormSlots`, `FormSubmission`, `FormSubmit`, `FormSubmitContext`, `FormSubmitOptions`,
`FormValidationTrigger`, `FormValidatorDescriptor`, `FormViewProps`, `FormViewSlots`, `FrameworkAdaptersInput`, `FrameworkPluginOptions`,
`FrameworkUiDefaultsInput`, `Label`, `LabelDictionary`, `ListExportConfiguration`, `ListFilterField`, `ListFilterFieldOption`,
`ListFilters`, `ListViewActions`, `ListViewBodyVariant`, `ListViewDeleteState`, `ListViewFilterControls`, `ListViewProps`,
`ListViewSlotActions`, `Load`, `LoadSignalContext`, `LocationOperations`, `LocationPrediction`, `MaybePromise`,
`NamespacedQuery`, `NamespacedQueryOptions`, `OptionLoad`, `OptionLoadContext`, `QueryKey`, `QueryLocationAdapter`,
`QueryNamespace`, `QueryRuntimeDefaults`, `QueryValues`, `RawSchema`, `RawSchemaInput`, `RawSchemaOutput`,
`RecordIdentity`, `RecordIdentityValue`, `RecordLoadContext`, `RecordReader`, `RecordResult`, `RemixIconName`,
`RendererRegistriesInput`, `Resource`, `ResourceBinding`, `ResourceCreateDeclaration`, `ResourceCustomCommand`, `ResourceCustomContext`,
`ResourceCustomHandle`, `ResourceCustomPermission`, `ResourceDeleteDeclaration`, `ResourceDetailDeclaration`, `ResourceIdentityFunction`, `ResourceIdentityValue`,
`ResourceInvalidation`, `ResourceListDeclaration`, `ResourceOperation`, `ResourceRoute`, `ResourceRouteParams`, `ResourceRoutePermission`,
`ResourceRouteRequirement`, `ResourceRuntime`, `ResourceStaticRoute`, `ResourceUpdateDeclaration`, `ResourceVisibility`, `RouteTarget`,
`RoutedTabItem`, `RowReorderPayload`, `SchemaIssue`, `SchemaParseResult`, `Source`, `StandardRowOperation`,
`StatusChipColor`, `StatusChipOption`, `StatusChipVariant`, `SubmitError`, `SubtreeFooterRows`, `TableColumn`,
`TableColumnCell`, `TableColumnContext`, `TableColumnEntry`, `TableColumnsContext`, `TableContentProps`, `TableDefinition`,
`TableFooterCell`, `TableFooterRow`, `TableProps`, `TreePresentationOptions`, `TreeRowContext`, `TreeRowScope`,
`TreeTableProps`, `UiAdapter`, `UploadContext`, `UploadOperation`, `UploadProgress`, `UseCollectionOptions`,
`ViewTabsItem`, `ViewTabsProps`

## `@southneuhof/loom/assets`

[Source exports](src/assets/index.ts)

### Functions and values

- `useAssetAdapter` `()` ([src/assets/index.ts#L27](src/assets/index.ts#L27))

### Types

`AssetAdapter`, `AssetPreview`, `AssetValue`

## `@southneuhof/loom/file-manager`

[Source exports](src/file-manager/index.ts)

### Components

- `AssetPicker` ([src/file-manager/AssetPicker.vue](src/file-manager/AssetPicker.vue)) | props: `accept` | emits: `select`, `cancel`

### Functions and values

- `FileManagerPlugin` ([src/file-manager/index.ts#L16](src/file-manager/index.ts#L16))
- `useFileManager` `()` ([src/file-manager/provider.ts#L37](src/file-manager/provider.ts#L37))
- `useOptionalFileManager` `()` ([src/file-manager/provider.ts#L36](src/file-manager/provider.ts#L36))

### Types

`FileManagerListContext`, `FileManagerOperations`, `FileManagerPluginOptions`, `FileManagerValueAdapter`, `ManagedAsset`

## `@southneuhof/loom/renderers`

[Source exports](src/renderers/index.ts)

### Functions and values

- `builtInFormRenderers` ([src/renderers/form.ts#L20](src/renderers/form.ts#L20))
- `createRendererRegistries` `(input: RendererRegistriesInput = {})` ([src/renderers/registry.ts#L48](src/renderers/registry.ts#L48))
- `createRendererRegistry` `(surface: 'form', initial?: Record<string, unknown>)` ([src/renderers/registry.ts#L31](src/renderers/registry.ts#L31))
- `rendererCapabilities` `(component: Component)` ([src/renderers/registry.ts#L72](src/renderers/registry.ts#L72))
- `rendererRegistriesKey` ([src/renderers/registry.ts#L52](src/renderers/registry.ts#L52))
- `useRendererRegistries` `()` ([src/renderers/registry.ts#L54](src/renderers/registry.ts#L54))
- `useRendererRegistry` `(surface: 'form')` ([src/renderers/registry.ts#L60](src/renderers/registry.ts#L60))

### Types

`DisplayRendererComponents`, `DisplayRendererHasValue`, `DisplayRendererKey`, `DisplayRendererProps`, `DisplayRendererRegistriesInput`, `DisplayRendererRegistry`,
`DisplayRendererValue`, `FormComponentModelInput`, `FormRenderer`, `FormRendererCapabilities`, `FormRendererComponents`, `FormRendererKey`,
`FormRendererModelValue`, `FormRendererNeedsProps`, `FormRendererPropBag`, `FormRendererProps`, `FormRendererRegistriesInput`, `FormRendererRegistry`,
`RendererRegistries`, `RendererRegistriesInput`, `RendererRegistry`, `RendererSurface`

## `@southneuhof/loom/inputs/rich-text`

[Source exports](src/inputs/rich-text.ts)

### Functions and values

- `RichTextInput` ([src/inputs/rich-text.ts#L6](src/inputs/rich-text.ts#L6))
- `richTextRenderer` ([src/inputs/rich-text.ts#L8](src/inputs/rich-text.ts#L8))

## `@southneuhof/loom/inputs/location`

[Source exports](src/inputs/location.ts)

### Functions and values

- `LocationInput` ([src/inputs/location.ts#L3](src/inputs/location.ts#L3))
- `locationRenderers` ([src/inputs/location.ts#L6](src/inputs/location.ts#L6))
- `MultiLocationInput` ([src/inputs/location.ts#L4](src/inputs/location.ts#L4))

## `@southneuhof/loom/inputs/calendar-period`

[Source exports](src/inputs/calendar-period.ts)

### Functions and values

- `calendarPeriodRenderers` ([src/inputs/calendar-period.ts#L10](src/inputs/calendar-period.ts#L10))
- `MonthInput` ([src/inputs/calendar-period.ts#L7](src/inputs/calendar-period.ts#L7))
- `YearInput` ([src/inputs/calendar-period.ts#L8](src/inputs/calendar-period.ts#L8))

## `@southneuhof/loom/inputs/media`

[Source exports](src/inputs/media.ts)

### Functions and values

- `CameraInput` ([src/inputs/media.ts#L6](src/inputs/media.ts#L6))
- `ColorInput` ([src/inputs/media.ts#L3](src/inputs/media.ts#L3))
- `DrawingCanvas` ([src/inputs/media.ts#L4](src/inputs/media.ts#L4))
- `IconSelectInput` ([src/inputs/media.ts#L5](src/inputs/media.ts#L5))
- `mediaRenderers` ([src/inputs/media.ts#L8](src/inputs/media.ts#L8))
