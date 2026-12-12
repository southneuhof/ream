const sheetMarker = '[data-xlsx-sheet]'

export function worksheetName(name: string): string {
  return name.slice(0, 31)
}

export function discoverSheets(target: HTMLElement): { element: HTMLElement; name: string }[] {
  const roots = target.matches(sheetMarker) ? [target] : [...target.querySelectorAll<HTMLElement>(sheetMarker)].filter(element => {
    const parentSheet = element.parentElement?.closest(sheetMarker)
    return !parentSheet || !target.contains(parentSheet)
  })
  return (roots.length ? roots : [target]).map((element, index) => ({
    element,
    name: worksheetName(element.getAttribute('data-xlsx-sheet') || `Sheet${index + 1}`),
  }))
}
