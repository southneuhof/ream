import { describe, expect, it, vi } from 'vitest'
import tinymce from 'tinymce/tinymce'
import { frame, mountInput } from './harness'
import { createFrameworkQueryClient } from '../../../query/client'
import RichTextInput from '../RichTextInput.vue'

describe('RichTextInput browser iframe links', () => {
  it('updates iframe aria attributes without replacing editor content or focus', async () => {
    const { host, setProps, cleanup } = mountInput(RichTextInput, {
      model: 'Persistent editor text.',
      props: { id: 'rich-text-control', label: 'Description', helperMessage: 'Initial.', error: 'Initial error.' },
      queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
    })

    await vi.waitFor(() => {
      expect(host.querySelector('iframe')).not.toBeNull()
      expect(tinymce.get('rich-text-control')).toBeDefined()
    }, { timeout: 15000 })
    const editor = tinymce.get('rich-text-control')!
    const iframe = host.querySelector('iframe')!
    const errorId = host.querySelector<HTMLElement>('[role="alert"]')!.id
    expect(iframe.getAttribute('aria-describedby')).toContain(errorId)
    expect(iframe.getAttribute('aria-invalid')).toBe('true')

    iframe.focus()
    setProps({ error: '', helperMessage: 'Updated.' })
    await vi.waitFor(async () => {
      await frame(1)
      expect(iframe.getAttribute('aria-invalid')).toBeNull()
      expect(iframe.getAttribute('aria-describedby')).not.toContain(errorId)
    })
    expect(host.querySelector('iframe')).toBe(iframe)
    expect(editor.getContent()).toContain('Persistent editor text.')
    expect(document.activeElement).toBe(iframe)

    cleanup()
    await vi.waitFor(() => expect(tinymce.get('rich-text-control')).toBeNull())
  })
})
