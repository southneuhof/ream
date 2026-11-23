import assert from 'node:assert/strict'

export const editorFrameSelector = 'iframe[title="Visual Editor"]'

export async function editorFrame(tab, path) {
  const iframe = tab.locator(editorFrameSelector)
  await iframe.waitFor()
  const element = await iframe.elementHandle()
  const frame = await element.contentFrame()
  assert(frame, 'The Editor pane must contain a browsing context.')
  await frame.waitForURL(url => url.origin === new URL(tab.url()).origin && url.pathname === path)
  await frame.waitForFunction(() => window.apos?.adminBar?.editMode === true && !!window.cartaEditor)
  return frame
}

export async function openEditorInAdmin(tab, link, adminUrl, path) {
  await link.waitFor()
  const shell = await tab.locator('.authenticated-shell').elementHandle()
  await link.click()
  await tab.waitForURL(url => url.origin + url.pathname === adminUrl + '/editor' && url.searchParams.get('path') === path)
  const frame = await editorFrame(tab, path)
  assert(await shell.evaluate(element => element.isConnected), 'Opening the Editor must retain the Admin Panel shell.')
  return frame
}

export async function localizeInEditor(tab, { editorUrl, frame = tab, targetLocale, manager = '@apostrophecms/page' }) {
  if (editorUrl) await tab.goto(editorUrl)
  await frame.waitForFunction(() => window.apos?.adminBar?.editMode === true)

  const settings = frame.locator('.apos-admin-bar__control-set--mode-and-settings')
  await settings.getByRole('button', { name: 'More Options', exact: true }).click()
  await settings.getByRole('menuitem', { name: 'Localize...', exact: true }).click()

  const wizard = frame.locator('.apos-i18n-localize')
  await frame.locator('.apos-i18n-localize:not(.apos-wizard-busy)')
    .getByRole('heading', { name: 'Localize Content', exact: true }).waitFor()
  const next = wizard.getByRole('button', { name: 'Next', exact: true })
  const thisDocument = wizard.getByText('This document', { exact: true })
  if (await thisDocument.isVisible()) {
    await thisDocument.click()
    await next.click()
  }

  await wizard.locator('[data-apos-test="localeItem"]').filter({ hasText: targetLocale }).click()
  await next.click()
  const confirm = wizard.getByRole('button', { name: 'Localize Content', exact: true })
  const [response] = await Promise.all([
    tab.waitForResponse(response => {
      const { pathname } = new URL(response.url())
      return response.request().method() === 'POST' && pathname.startsWith(`/api/v1/${manager}/`) && pathname.endsWith('/localize')
    }),
    confirm.click(),
  ])
  assert.ok(response.ok(), `The Editor could not localize the document. HTTP ${response.status()}.`)
  await frame.getByRole('alert').filter({ hasText: '1 document successfully localized' }).waitFor()
  await frame.waitForFunction(() => window.apos.modal.get().length === 0)
  return response.json()
}
