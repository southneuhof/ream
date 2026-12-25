export { FrameworkPlugin, type FrameworkPluginOptions } from './plugin'
export {
  defaultDataAdapter, createResourceRuntime, useResourceRuntime,
  type DataAdapter, type UiAdapter, type QueryRuntimeDefaults,
  type FrameworkAdaptersInput, type ResourceRuntime,
} from './runtime'
export type { DisplayFormatterOptions } from './display/formatters'
export type { FrameworkUiDefaultsInput } from './defaults/uiDefaults'
export { useAssetAdapter, type AssetAdapter, type AssetPreview, type AssetValue } from './assets/index'
export {
  WriteRefreshError, isStandardRowOperation,
  type Load, type LoadSignalContext, type CollectionQuery, type CollectionLoadContext, type RecordLoadContext,
  type MaybePromise, type RecordIdentity, type RecordIdentityValue, type OptionLoadContext, type OptionLoad,
  type CollectionMeta, type CollectionResult, type RecordResult, type SubmitError, type SchemaIssue,
  type UploadProgress, type UploadContext, type UploadOperation,
  type Coordinate, type LocationPrediction, type LocationOperations,
  type Label, type LabelDictionary,
  type ResourceOperation, type StandardRowOperation, type AccessRequest, type AccessAdapter,
} from './contracts'
export type { RawSchema, RawSchemaInput, RawSchemaOutput, SchemaParseResult } from './schemas'
export type { QueryNamespace, QueryValues, QueryLocationAdapter, QueryKey, ResourceInvalidation } from './query/client'
export { createFrameworkQueryClient, invalidateResourceData, useFrameworkQueryClient } from './query/client'
export { useNamespacedQuery, type NamespacedQuery, type NamespacedQueryOptions } from './query/namespace'
export { useLoader } from './query/loader'
export { createPageReadiness, usePageReadiness } from './query/client'
export type {
  BaseInputControlBindings, FormBehaviorContext, FormBehavior, FormInput, FormFieldContext, FormFieldsContext,
  FormFieldBinding, BoundFormInput, FormFields, FormDraft, FormDraftSnapshot, FormInputSlotField,
  FormInputSlotProps, FormActionSlotProps, FormSubmitContext, FormSubmitOptions, FormSubmission, FormExposed,
  FormSlots, FormDefinitionValidatorContext, FormDefinitionValidatorResult, FormValidatorDescriptor,
  FormValidationTrigger, FormSection, FormDefinition,
} from './forms/contracts'
export type { DialogFormCloseContext, DialogFormCloseReason, DialogFormSlots, DialogFormProps, BeforeSubmit, FormProps, FormSubmit } from './forms/props'
export { defineForm } from './forms/defineForm'
export {
  defineTable,
  type TableColumn, type TableColumnCell, type TableColumnContext, type TableColumnEntry,
  type TableDefinition, type TableColumnsContext,
} from './tables'
export {
  defineDetail,
  type DetailField, type DetailFieldContext, type DetailFieldEntry, type DetailSection,
  type DetailDefinition, type DetailFieldsContext,
} from './details'
export type { DisplayField, DisplayValueConfiguration } from './display/resolveDisplay'
export {
  defineResource, createResourceRouteAccess,
  type Resource, type ResourceBinding, type ResourceCreateDeclaration, type ResourceCustomCommand,
  type ResourceCustomContext, type ResourceCustomHandle, type ResourceCustomPermission,
  type ResourceDeleteDeclaration, type ResourceDetailDeclaration, type ResourceIdentityFunction,
  type ResourceIdentityValue, type ResourceListDeclaration, type ResourceRoute,
  type ResourceRoutePermission, type ResourceRouteParams, type ResourceStaticRoute,
  type ResourceUpdateDeclaration, type ResourceVisibility, type ResourceRouteRequirement, type Source,
} from './resources/define'
export { useResource } from './resources/useResource'
export { saveBlob } from './exports/saveBlob'
export type {
  ExportFormat, ExportDownloadOption, ExportOptions, ExportValueConfiguration, ExportTableColumnEntry,
  ExportDetailFieldEntry, ListExportConfiguration, DetailExportConfiguration, ExportControls,
} from './exports/contracts'
export type { FormRendererComponents, FormRendererKey, FormRenderer, FormRendererProps, FormRendererModelValue } from './renderers/formContracts'
export type { FormRendererRegistriesInput, DisplayRendererRegistriesInput, RendererRegistriesInput } from './renderers/registry'
export type { DisplayRendererComponents, DisplayRendererKey, DisplayRendererProps } from './renderers/displayContracts'
export type {
  AfterSubmitContext, DetailViewActions, DetailViewControls, DetailViewProps, DetailViewReadyProps, FormViewProps,
  FormViewSlots, ListFilterField, ListFilterFieldOption, ListFilters, ListViewActions, ListViewBodyVariant,
  ListViewDeleteState, ListViewFilterControls, ListViewProps, ListViewSlotActions, RouteTarget,
} from './components/views/contracts'
export { default as ListView } from './components/views/ListView.vue'
export { default as DetailView } from './components/views/DetailView.vue'
export { default as FormView } from './components/views/FormView.vue'
export { default as PageHeader } from './components/views/PageHeader.vue'
export { default as FilterPopover } from './components/views/ListFilterPopover.vue'
export type {
  CollectionSourceOptions, CollectionSlotProps, TableProps, TreeTableProps, TableContentProps, TableFooterCell,
  TableFooterRow, TreeRowScope, SubtreeFooterRows, TreeRowContext, TreePresentationOptions, DetailProps, RowReorderPayload,
} from './components/core/contracts'
export { default as Table } from './components/core/Table.vue'
export { default as TreeTable } from './components/core/TreeTable.vue'
export { default as TableContent } from './components/core/TableContent.vue'
export { default as Detail } from './components/core/Detail.vue'
export { default as Form } from './components/core/Form.vue'
export { useCollection, type CollectionReader, type UseCollectionOptions } from './components/core/useCollection'
export { useRecord, type RecordReader } from './components/core/useRecord'
export { default as Icon, type RemixIconName } from './components/base/Icon.vue'
export { default as ImagePreview } from './components/base/ImagePreview.vue'
export { default as ImagePreviewMulti } from './components/base/ImagePreviewMulti.vue'
export { default as Loader } from './components/base/Loader.vue'
export { default as LoadingState } from './components/base/LoadingState.vue'
export { default as StatusChip, type StatusChipColor, type StatusChipOption, type StatusChipVariant } from './components/base/StatusChip.vue'
export { default as Toast } from './components/base/Toast.vue'
export { default as ConfirmationDialog, type ConfirmationDialogActions } from './components/composites/ConfirmationDialog.vue'
export { default as DialogForm } from './components/composites/DialogForm.vue'
export { default as IframePreviewDialog } from './components/composites/IframePreviewDialog.vue'
export { default as ViewTabs } from './components/composites/ViewTabs.vue'
export type { ViewTabsItem, RoutedTabItem, ViewTabsProps } from './components/composites/viewTabs'
export { default as LookupInput } from './components/composites/form-inputs/LookupInput.vue'
export { default as TableInput } from './components/composites/form-inputs/TableInput.vue'
export { default as CheckboxGroupInput } from './components/inputs/CheckboxGroupInput.vue'
export { default as CheckboxInput } from './components/inputs/CheckboxInput.vue'
export { default as DateInput } from './components/inputs/DateInput.vue'
export { default as DateRangeInput } from './components/inputs/DateRangeInput.vue'
export { default as FileInput } from './components/inputs/FileInput.vue'
export { default as ImageInput } from './components/inputs/ImageInput.vue'
export { default as NumberInput } from './components/inputs/NumberInput.vue'
export { default as PasswordInput } from './components/inputs/PasswordInput.vue'
export { default as Radio } from './components/inputs/Radio.vue'
export { default as RadioGroupInput } from './components/inputs/RadioGroupInput.vue'
export { default as SearchBox } from './components/inputs/SearchBox.vue'
export { default as SelectInput } from './components/inputs/SelectInput.vue'
export { default as SwitchInput } from './components/inputs/SwitchInput.vue'
export { default as TagInput } from './components/inputs/TagInput.vue'
export { default as TextInput } from './components/inputs/TextInput.vue'
export { default as TextareaInput } from './components/inputs/TextareaInput.vue'
export { default as TimeInput } from './components/inputs/TimeInput.vue'
export { default as FileComponent } from './components/utils/FileComponent.vue'
