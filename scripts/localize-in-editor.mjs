import assert from 'node:assert/strict'

export async function localizeInEditor(tab, { editorUrl, targetLocale, manager = '@apostrophecms/page' }) {
  if (editorUrl) await tab.goto(editorUrl)
  await tab.waitForFunction(() => window.apos?.adminBar?.editMode === true)

  const settings = tab.locator('.apos-admin-bar__control-set--mode-and-settings')
  await settings.getByRole('button', { name: 'More Options', exact: true }).click()
  await settings.getByRole('menuitem', { name: 'Localize...', exact: true }).click()

  const wizard = tab.locator('.apos-i18n-localize')
  await tab.locator('.apos-i18n-localize:not(.apos-wizard-busy)')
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
  await tab.getByRole('alert').filter({ hasText: '1 document successfully localized' }).waitFor()
  await wizard.getByRole('heading', { name: 'Localize Content', exact: true }).waitFor({ state: 'hidden' })
  return response.json()
}
