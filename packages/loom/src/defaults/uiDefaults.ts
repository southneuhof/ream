import { inject, type InjectionKey } from 'vue'

const createDefaults = () => ({
  locale: 'en-US',
  backLabel: undefined as string | undefined,
  submitLabel: 'Submit',
  saveLabel: 'Save',
  previewUnavailableLabel: 'Preview is unavailable for this file type.',
  loadingLabel: 'Loading…',
  notFoundLabel: 'Record not found.',
  retryLabel: 'Retry',
  activeFiltersLabel: ((count: number) => `${count} active`),
  applyFiltersLabel: 'Apply filters',
  resetFilterLabel: 'Reset filter',
  exportLabel: 'Export',
  exportPdfLabel: 'Export as PDF',
  exportXlsxLabel: 'Export as XLSX',
  exportWorksheetLabel: 'Data',
  exportWorksheetsLabel: 'Worksheets',
  exportDocumentLabel: 'Export document',
  exportPreviewLabel: 'Export preview',
  addLabel: 'Add',
  addRowLabel: 'Add row',
  editRowLabel: 'Edit row',
  cancelLabel: 'Cancel',
  confirmTitle: 'Are you sure you want to continue?',
  confirmMessage: 'Select Continue to proceed.',
  removeLabel: 'Remove',
  expandLabel: 'Expand',
  collapseLabel: 'Collapse',
  selectPlaceholder: 'Select an option',
  searchPlaceholder: 'Search…',
  emptyOptionsLabel: 'No options available.',
  clearSelectionLabel: 'Clear selection',
})

export interface ResolvedFrameworkUiDefaults extends UiDefaults {
  backLabel?: string
}
type UiDefaults = Omit<ReturnType<typeof createDefaults>, 'backLabel'>

export interface FrameworkUiDefaultsInput extends Partial<UiDefaults> {
  backLabel?: string
}

export const frameworkUiDefaultsKey: InjectionKey<ResolvedFrameworkUiDefaults> =
  Symbol.for('loom-ui-defaults')

export function resolveFrameworkUiDefaults(input: FrameworkUiDefaultsInput = {}): ResolvedFrameworkUiDefaults {
  const resolved: ResolvedFrameworkUiDefaults = createDefaults()
  for (const key of Object.keys(resolved) as (keyof ResolvedFrameworkUiDefaults)[]) {
    const value = input[key]
    if (key === 'backLabel' && value === undefined) delete resolved.backLabel
    else if (key === 'backLabel' || value != null) Object.assign(resolved, { [key]: value })
  }
  return resolved
}

export function useFrameworkUiDefaults(): ResolvedFrameworkUiDefaults {
  return inject(frameworkUiDefaultsKey, undefined) ?? resolveFrameworkUiDefaults()
}
