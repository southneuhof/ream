import { DEFAULT_ALLOWED_OUTSIDE_SELECTORS } from '@southneuhof/loom-m3-core'
import { shallowRef } from 'vue'

const outsideInteractionSelectors = shallowRef<readonly string[]>(DEFAULT_ALLOWED_OUTSIDE_SELECTORS)

export function getOutsideInteractionSelectors(): readonly string[] {
  return outsideInteractionSelectors.value
}

export function registerOutsideInteractionSelectors(selectors: readonly string[]): void {
  outsideInteractionSelectors.value = [...new Set([...outsideInteractionSelectors.value, ...selectors])]
}
