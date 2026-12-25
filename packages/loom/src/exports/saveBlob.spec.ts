import { Blob, resolveObjectURL } from 'node:buffer'
import { URL } from 'node:url'
import { expect, it, vi } from 'vitest'
import { saveBlob } from '../index'

it('downloads a blob with the given filename and releases its URL after the click', async () => {
  vi.stubGlobal('URL', URL)
  vi.useFakeTimers()
  let download: { filename: string; url: string; blob: Blob | undefined } | undefined
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    download = { filename: this.download, url: this.href, blob: resolveObjectURL(this.href) }
  })

  try {
    saveBlob(new Blob(['report data']), 'report.csv')
    expect(download?.filename).toBe('report.csv')
    expect(await download?.blob?.text()).toBe('report data')
    expect(resolveObjectURL(download!.url)).toBeDefined()
    await vi.runAllTimersAsync()
    expect(resolveObjectURL(download!.url)).toBeUndefined()
  } finally {
    if (download) URL.revokeObjectURL(download.url)
    click.mockRestore()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})
