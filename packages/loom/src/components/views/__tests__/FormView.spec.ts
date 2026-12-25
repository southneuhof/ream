import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { RouterView } from 'vue-router'
import { z } from 'zod'
import type { FormExposed } from '../../../forms/contracts'
import type { AfterSubmitContext } from '../contracts'
import FormView from '../FormView.vue'
import { type FormHandle, flush, mountCore, setText } from '../../core/__tests__/harness'
import { asset, selectFiles, testAssetAdapter } from '../../inputs/__tests__/harness'
import type { AssetValue } from '../../../assets/index'

const form = { schema: z.object({ name: z.string() }), fields: { name: { label: 'Name', renderer: 'text' } } }
const formProps = (submit = async (): Promise<unknown> => ({ id: '1' })) => ({ ...form, initialData: { name: 'Admin' }, submit })
const controls = (view: ReturnType<typeof mountCore>) => ({
  cancel: view.find<HTMLButtonElement>('.is-form-view-controls button[type="button"]')!,
  submit: view.find<HTMLButtonElement>('.is-form-view-controls button[type="submit"]')!,
})
const submitForm = async (view: ReturnType<typeof mountCore>) => { view.find('form')!.dispatchEvent(new Event('submit')); await flush() }

describe('FormView', () => {
  it('loads data, exposes managed form API, hides Save without submit, and forwards actions slot', async () => {
    const readOnly = mountCore(FormView, { form: { ...form, modelValue: { name: 'Admin' } } })
    await flush()
    expect(controls(readOnly).submit).toBeNull()

    const load = vi.fn(async () => ({ name: 'Loaded' }))
    const pending = Promise.withResolvers<{ id: number }>()
    const onSubmitted = vi.fn()
    const view = mountCore(FormView, { form: { ...form, load, submit: () => pending.promise }, onSubmitted, successMessage: false })
    const exposed = view.exposed() as FormExposed<{ name: string }, { name: string }, { id: number }>
    await flush()
    setText(view, 'name', 'Updated')
    await flush()
    expect(exposed.dirty).toBe(true)
    const saving = exposed.submit()
    await flush()
    expect(controls(view).submit.disabled).toBe(true)
    expect(controls(view).cancel.disabled).toBe(true)
    pending.resolve({ id: 1 })
    await saving
    expect(onSubmitted).toHaveBeenCalledExactlyOnceWith({ result: { id: 1 }, values: { name: 'Updated' } })
    exposed.reset()
    await flush()
    expect(exposed.draft).toEqual({ name: 'Loaded' })
    await exposed.refresh()
    expect(load).toHaveBeenCalledTimes(2)

    const scopes: Array<Record<string, unknown>> = []
    const slotted = mountCore(FormView, { form: formProps() }, {
      slots: { 'form-actions': (s) => { scopes.push(s); return h('button', { type: 'submit' }, 'Save') } },
    })
    await flush()
    expect(slotted.find('.is-form-view-controls')).toBeNull()
    expect(scopes.at(-1)).toMatchObject({ submit: expect.any(Function), dirty: false })
  })

  it('disables Save on post-write failure or pending upload while keeping Cancel enabled', async () => {
    const submit = vi.fn().mockRejectedValue(Object.assign(new Error('Write unconfirmed'), { postWrite: true }))
    const failed = mountCore<FormHandle>(FormView, { form: formProps(submit) })
    await submitForm(failed)
    expect(controls(failed).submit.disabled).toBe(true)
    expect(controls(failed).cancel.disabled).toBe(false)
    await failed.exposed().submit()
    expect(submit).toHaveBeenCalledOnce()

    const upload = Promise.withResolvers<AssetValue>()
    const uploading = mountCore(FormView, {
      form: { schema: z.object({ files: z.array(z.custom<AssetValue>()) }), fields: { files: { renderer: 'file', props: { multi: true } } }, initialData: { files: [] }, submit: async () => undefined },
    }, { adapters: { assets: { ...testAssetAdapter, upload: () => upload.promise } } })
    await flush()
    selectFiles(uploading.host, new File(['a'], 'a.pdf', { type: 'application/pdf' }))
    await flush()
    expect(controls(uploading).submit.disabled).toBe(true)
    expect(controls(uploading).cancel.disabled).toBe(false)
    upload.resolve(asset('a.pdf'))
    await flush()
    expect(controls(uploading).submit.disabled).toBe(false)
  })

  it('guards dirty route exits and beforeunload, and controls afterSubmit navigation', async () => {
    const view = mountCore(RouterView, {})
    const { router } = view
    router.addRoute({ path: '/form', component: FormView, props: { form: formProps() } })
    router.addRoute({ path: '/other', component: { render: () => h('p', 'Other') } })
    await router.push('/other')
    await router.push('/form')
    await flush()
    const canLeave = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    expect(canLeave()).toBe(true)
    setText(view, 'name', 'Editor')
    await flush()
    expect(canLeave()).toBe(false)

    const choose = async (choice: string) => {
      let btn: HTMLButtonElement | undefined
      await vi.waitFor(() => { btn = [...(document.querySelector('[role="dialog"]')?.querySelectorAll('button') ?? [])].find((b) => b.textContent === choice); expect(btn).toBeDefined() })
      btn!.click()
    }
    const nav = router.push('/other')
    await choose('Stay')
    await nav
    expect(router.currentRoute.value.path).toBe('/form')
    controls(view).cancel.click()
    await choose('Discard changes')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/other'))
    view.unmount()

    for (const [mode, expected] of [['navigate', '/custom'], ['prevent', '/'], ['default', '/records/1']] as const) {
      const navView = mountCore(FormView, {
        form: formProps(), defaultTo: (r: { id: string }) => `/records/${r.id}`,
        afterSubmit: ({ navigate, preventDefaultNavigation }: AfterSubmitContext<unknown>) =>
          mode === 'navigate' ? navigate('/custom') : mode === 'prevent' ? preventDefaultNavigation() : undefined,
      })
      await navView.router.isReady()
      await submitForm(navView)
      await vi.waitFor(() => expect(navView.router.currentRoute.value.path).toBe(expected))
      navView.unmount()
    }

    const submitted = vi.fn()
    const failing = mountCore(FormView, { form: formProps(), onSubmitted: submitted, defaultTo: '/default', afterSubmit: () => { throw new Error('Effect failed') } })
    const replace = vi.spyOn(failing.router, 'replace')
    await submitForm(failing)
    expect(submitted).toHaveBeenCalledOnce()
    expect(replace).not.toHaveBeenCalled()
  })
})
