import { inject, type Component, type InjectionKey } from 'vue'
import type { FormRendererComponents } from './formContracts'
import type { DisplayRendererComponents } from './displayContracts'

export type RendererSurface = 'form' | 'display'

export interface RendererRegistry {
  register: (key: string, renderer: Component) => void
  get: (key: string) => Component | undefined
  require: (key: string) => Component
  has: (key: string) => boolean
  keys: () => string[]
}

export interface FormRendererRegistry extends Omit<RendererRegistry, 'register'> {
  register<K extends keyof FormRendererComponents & string>(
    key: K,
    renderer: Component,
  ): void
}

export interface DisplayRendererRegistry extends Omit<RendererRegistry, 'register'> {
  register<K extends keyof DisplayRendererComponents & string>(
    key: K,
    renderer: DisplayRendererComponents[K],
  ): void
}

export interface RendererRegistries {
  form: FormRendererRegistry
  display: DisplayRendererRegistry
}

export function createRendererRegistry(
  surface: 'form',
  initial?: Record<string, unknown>,
): FormRendererRegistry
export function createRendererRegistry(
  surface: 'display',
  initial?: DisplayRendererRegistriesInput,
): DisplayRendererRegistry
export function createRendererRegistry(
  surface: RendererSurface,
  initial: Record<string, unknown> = {},
): RendererRegistry {
  const renderers = new Map<string, Component>()
  for (const [key, renderer] of Object.entries(initial)) {
    if (!isComponent(renderer)) {
      throw new Error(`[loom][RENDERER_INVALID] Registered renderer "${key}" must be a component.`)
    }
    renderers.set(key, renderer)
  }

  return {
    register: (key, renderer) => void renderers.set(key, renderer),
    get: (key) => renderers.get(key),
    has: (key) => renderers.has(key),
    keys: () => [...renderers.keys()],
    require: (key) => {
      const renderer = renderers.get(key)
      if (!renderer) {
        throw new Error(
          `[loom][RENDERER_NOT_REGISTERED] No ${surface} renderer registered for "${key}". Registered: ${[...renderers.keys()].join(', ') || 'none'}.`,
        )
      }
      return renderer
    },
  }
}

export type FormRendererRegistriesInput = {
  [K in keyof FormRendererComponents]?: Component
}

export type DisplayRendererRegistriesInput = {
  [K in keyof DisplayRendererComponents]?: DisplayRendererComponents[K]
}

export interface RendererRegistriesInput {
  form?: FormRendererRegistriesInput
  display?: DisplayRendererRegistriesInput
}

export function createRendererRegistries(input: RendererRegistriesInput = {}): RendererRegistries {
  return {
    form: createRendererRegistry('form', input.form),
    display: createRendererRegistry('display', input.display),
  }
}

function isComponent(value: unknown): value is Component {
  return typeof value === 'function' || (typeof value === 'object' && value !== null)
}

export const rendererRegistriesKey: InjectionKey<RendererRegistries> = Symbol.for('loom-renderers')

export function useRendererRegistries(): RendererRegistries {
  const registries = inject(rendererRegistriesKey)
  if (!registries) throw new Error('[loom] FrameworkPlugin is not installed.')
  return registries
}

export function useRendererRegistry(surface: 'form'): FormRendererRegistry
export function useRendererRegistry(surface: 'display'): DisplayRendererRegistry
export function useRendererRegistry(surface: RendererSurface): RendererRegistry | FormRendererRegistry | DisplayRendererRegistry {
  return useRendererRegistries()[surface]
}

export interface FormRendererCapabilities {
  field?: boolean
  context?: boolean
}

declare module 'vue' {
  interface ComponentCustomOptions {
    loomForm?: FormRendererCapabilities
  }
}

export const rendererCapabilities = (component: Component): FormRendererCapabilities | undefined =>
  'loomForm' in component ? component.loomForm : undefined
