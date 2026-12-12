import assert from 'node:assert/strict'

export async function verifyLocalizedMasters({ browser, origin, adminUrl, publisher }) {
  const context = await browser.newContext({ storageState: await publisher.storageState() })
  try {
    const tab = await context.newPage()
    tab.setDefaultTimeout(15_000)
    const api = origin.cms + '/api/v1/carta'
    const languageResponse = await context.request.get(api + '/locales')
    assert.equal(languageResponse.status(), 200)
    const { defaultLocale, locales } = await languageResponse.json()
    const alternate = locales.find(locale => locale.name !== defaultLocale)
    assert(alternate, 'The Masters localization verification needs another content language.')

    const list = adminUrl + '/masters/project-categories'
    const collection = api + '/masters/project-categories'
    const localTitle = 'Kategori verifikasi bahasa'
    const translatedTitle = 'Localized business category'
    const created = await context.request.post(collection, { data: { title: localTitle, code: 'locale-verification' } })
    assert.equal(created.status(), 201, await created.text())
    const { id } = await created.json()
    const detail = collection + '/' + id
    const translatedDetail = detail + '?aposLocale=' + alternate.name
    assert.equal((await context.request.get(translatedDetail)).status(), 404)

    await tab.goto(list)
    async function searchFor(title) {
      const results = tab.waitForResponse(response => {
        const url = new URL(response.url())
        return url.pathname.endsWith('/master-families/project-categories') && url.searchParams.get('search') === title
      })
      await tab.getByPlaceholder('Search...').fill(title)
      await results
    }
    await searchFor(localTitle)
    const parent = tab.getByRole('row').filter({ has: tab.getByText(localTitle, { exact: true }) })
    const branch = parent.getByRole('button', { name: /^(Collapse|Expand) / })
    const missing = tab.getByRole('row').filter({ has: tab.getByRole('cell', { name: alternate.label, exact: true }) })
    const createDraft = missing.getByRole('button', { name: 'Create draft', exact: true })
    await branch.click()
    await createDraft.waitFor({ state: 'hidden' })
    await branch.click()
    await createDraft.click()
    await tab.waitForURL(url => url.origin + url.pathname === list + '/' + id + '/edit' && url.searchParams.get('aposLocale') === alternate.name)
    const title = tab.getByRole('textbox', { name: /^Title\b/ })
    await title.waitFor()
    assert.equal(await title.inputValue(), localTitle)
    const copied = await (await context.request.get(translatedDetail)).json()
    assert.equal(copied.id, id)
    assert.equal(copied.locale, alternate.name)
    assert.equal(copied.published, false)

    await tab.goto(list)
    await tab.getByPlaceholder('Search...').fill(localTitle)
    const child = tab.getByRole('row').filter({ has: tab.getByRole('cell', { name: alternate.label, exact: true }) })
      .filter({ has: tab.getByRole('cell', { name: 'Draft', exact: true }) })
    await child.getByRole('link', { name: 'Edit', exact: true }).click()
    await title.waitFor()
    assert.equal(await title.inputValue(), localTitle)
    await title.fill(translatedTitle)
    await tab.getByRole('button', { name: 'Save and publish', exact: true }).click()
    await tab.waitForURL(url => url.origin + url.pathname === list && url.searchParams.get('aposLocale') === alternate.name)
    await searchFor(translatedTitle)
    const translated = tab.getByRole('row').filter({ has: tab.getByRole('cell', { name: translatedTitle, exact: true }) })
    await tab.getByText(localTitle, { exact: true }).waitFor()
    await translated.getByRole('button', { name: 'Detail', exact: true }).click()
    const dialog = tab.getByRole('dialog', { name: translatedTitle })
    await dialog.getByRole('cell', { name: 'locale-verification', exact: true }).waitFor()
    await dialog.getByRole('cell', { name: translatedTitle, exact: true }).waitFor()
    await tab.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    await translated.waitFor()
    assert.equal(await tab.getByTestId('content-language').count(), 0)
    const published = await (await context.request.get(translatedDetail)).json()
    assert.equal(published.title, translatedTitle)
    assert.equal(published.published, true)

    assert.equal((await (await context.request.get(detail)).json()).title, localTitle)

    await tab.goto(adminUrl + '/masters/projects/new?aposLocale=' + alternate.name)
    await title.fill('Localized project')
    await tab.getByRole('main').getByRole('combobox', { name: /Business category/ }).click()
    await tab.getByText(translatedTitle, { exact: true }).click()
    await tab.getByRole('button', { name: 'Save and publish', exact: true }).click()
    await tab.waitForURL(url => url.origin + url.pathname === adminUrl + '/masters/projects' && url.searchParams.get('aposLocale') === alternate.name)
    await tab.getByPlaceholder('Search...').fill('Localized project')
    const project = tab.getByRole('row').filter({ has: tab.getByText('Localized project', { exact: true }) })
    await project.getByRole('cell', { name: translatedTitle, exact: true }).waitFor()
  } finally {
    await context.close()
  }
}
