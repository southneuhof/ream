import { inject, type InjectionKey } from 'vue'

export interface FrameworkUiDefaultsInput {
  locale?: string
  backLabel?: string
  saveLabel?: string
  previewUnavailableLabel?: string
  submitLabel?: string
  loadingLabel?: string
  notFoundLabel?: string
  retryLabel?: string
  activeFiltersLabel?: (count: number) => string
  applyFiltersLabel?: string
  resetFilterLabel?: string
  exportLabel?: string
  exportPdfLabel?: string
  exportXlsxLabel?: string
  exportWorksheetLabel?: string
  exportWorksheetsLabel?: string
  exportDocumentLabel?: string
  exportPreviewLabel?: string
  addLabel?: string
  addRowLabel?: string
  editRowLabel?: string
  cancelLabel?: string
  confirmTitle?: string
  confirmMessage?: string
  removeLabel?: string
  expandLabel?: string
  collapseLabel?: string
  selectPlaceholder?: string
  searchPlaceholder?: string
  emptyOptionsLabel?: string
  clearSelectionLabel?: string
}

export interface ResolvedFrameworkUiDefaults {
  locale: string
  backLabel?: string
  saveLabel: string
  previewUnavailableLabel: string
  submitLabel: string
  loadingLabel: string
  notFoundLabel: string
  retryLabel: string
  activeFiltersLabel: (count: number) => string
  applyFiltersLabel: string
  resetFilterLabel: string
  exportLabel: string
  exportPdfLabel: string
  exportXlsxLabel: string
  exportWorksheetLabel: string
  exportWorksheetsLabel: string
  exportDocumentLabel: string
  exportPreviewLabel: string
  addLabel: string
  addRowLabel: string
  editRowLabel: string
  cancelLabel: string
  confirmTitle: string
  confirmMessage: string
  removeLabel: string
  expandLabel: string
  collapseLabel: string
  selectPlaceholder: string
  searchPlaceholder: string
  emptyOptionsLabel: string
  clearSelectionLabel: string
}

export const frameworkUiDefaultsKey: InjectionKey<ResolvedFrameworkUiDefaults> =
  Symbol.for('loom-ui-defaults')

export function resolveFrameworkUiDefaults(
  input: FrameworkUiDefaultsInput = {},
): ResolvedFrameworkUiDefaults {
  return {
    locale: input.locale ?? 'en-US',
    ...(input.backLabel === undefined ? {} : { backLabel: input.backLabel }),
    submitLabel: input.submitLabel ?? 'Submit',
    saveLabel: input.saveLabel ?? 'Save',
    previewUnavailableLabel: input.previewUnavailableLabel ?? 'Preview is unavailable for this file type.',
    loadingLabel: input.loadingLabel ?? 'Loading…',
    notFoundLabel: input.notFoundLabel ?? 'Record not found.',
    retryLabel: input.retryLabel ?? 'Retry',
    activeFiltersLabel: input.activeFiltersLabel ?? ((count) => `${count} active`),
    applyFiltersLabel: input.applyFiltersLabel ?? 'Apply filters',
    resetFilterLabel: input.resetFilterLabel ?? 'Reset filter',
    exportLabel: input.exportLabel ?? 'Export',
    exportPdfLabel: input.exportPdfLabel ?? 'Export as PDF',
    exportXlsxLabel: input.exportXlsxLabel ?? 'Export as XLSX',
    exportWorksheetLabel: input.exportWorksheetLabel ?? 'Data',
    exportWorksheetsLabel: input.exportWorksheetsLabel ?? 'Worksheets',
    exportDocumentLabel: input.exportDocumentLabel ?? 'Export document',
    exportPreviewLabel: input.exportPreviewLabel ?? 'Export preview',
    addLabel: input.addLabel ?? 'Add',
    addRowLabel: input.addRowLabel ?? 'Add row',
    editRowLabel: input.editRowLabel ?? 'Edit row',
    cancelLabel: input.cancelLabel ?? 'Cancel',
    confirmTitle: input.confirmTitle ?? 'Are you sure you want to continue?',
    confirmMessage: input.confirmMessage ?? 'Select Continue to proceed.',
    removeLabel: input.removeLabel ?? 'Remove',
    expandLabel: input.expandLabel ?? 'Expand',
    collapseLabel: input.collapseLabel ?? 'Collapse',
    selectPlaceholder: input.selectPlaceholder ?? 'Select an option',
    searchPlaceholder: input.searchPlaceholder ?? 'Search…',
    emptyOptionsLabel: input.emptyOptionsLabel ?? 'No options available.',
    clearSelectionLabel: input.clearSelectionLabel ?? 'Clear selection',
  }
}

export function useFrameworkUiDefaults(): ResolvedFrameworkUiDefaults {
  return inject(frameworkUiDefaultsKey, undefined) ?? resolveFrameworkUiDefaults()
}
