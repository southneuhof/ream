import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { cp, lstat, mkdir, mkdtemp, readFile, symlink } from 'node:fs/promises'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium, request } from 'playwright'
import { startDisposableMedia } from './disposable-media.mjs'
import { editorFrame, editorFrameSelector, localizeInEditor, openEditorInAdmin } from './localize-in-editor.mjs'
import { verifyMedia } from './verify-media.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const withHkr = process.argv.includes('--hkr')
const withHkrMedia = process.argv.includes('--hkr-media')
const anonymousMcp = process.argv.includes('--mcp-anonymous')
const withMcp = anonymousMcp || process.argv.includes('--mcp')
const origin = {
  cms: process.env.CARTA_CMS_ORIGIN || 'http://localhost:3000',
  site: process.env.CARTA_SITE_ORIGIN || 'http://localhost:4321',
}
const adminUrl = origin.site + '/admin'
const pagesUrl = adminUrl + '/pages'
const password = randomBytes(24).toString('base64url')
const mcpToken = withMcp && !anonymousMcp ? randomBytes(32).toString('base64url') : undefined
const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(APOS_|CARTA_|CLOUDFLARE_OS_|PORT$|HOST$|ADDRESS$)/.test(name)))
const env = {
  ...inherited,
  NODE_ENV: 'production',
  APOS_DEFAULT_DB_ADAPTER: 'sqlite',
  APOS_EXTERNAL_FRONT_KEY: randomBytes(32).toString('hex'),
  APOS_SESSION_SECRET: randomBytes(32).toString('hex'),
  CARTA_BOOTSTRAP_PASSWORD: password,
  CARTA_CMS_ORIGIN: origin.cms,
  CARTA_SITE_ORIGIN: origin.site,
  ...(withMcp ? { CARTA_MCP_USERNAME: 'ream-mcp' } : {}),
  ...(anonymousMcp ? { CARTA_MCP_ALLOW_ANONYMOUS: 'true' } : {}),
  ...(mcpToken ? { CARTA_MCP_TOKEN: mcpToken } : {}),
}
const children = []

async function requireLocalPort(value) {
  const url = new URL(value)
  assert.equal(url.protocol, 'http:')
  assert.equal(url.hostname, 'localhost')
  assert(url.port, 'Use an explicit local port for verification.')
  const server = createServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen({ port: Number(url.port), host: url.hostname }, resolve)
  }).catch(error => {
    throw new Error(`Verification needs the local port at ${value}.`, { cause: error })
  })
  await new Promise(resolve => server.close(resolve))
}

for (const value of Object.values(origin)) await requireLocalPort(value)
const local = join(root, '.local')
await mkdir(local, { recursive: true })
const output = await mkdtemp(join(local, 'verify-'))
process.stdout.write(`Verification logs and browser captures are in ${output}\n`)

const source = join(root, 'apps/apostrophe')
const backend = join(output, 'apostrophe')
const siteEntry = process.env.CARTA_VERIFY_SITE_ENTRY
  ? resolve(process.env.CARTA_VERIFY_SITE_ENTRY)
  : join(root, 'apps/site/dist/server/entry.mjs')
await mkdir(join(backend, 'public'), { recursive: true })
for (const entry of ['app.js', 'package.json', 'modules', 'lib', 'hkr', 'public/apos-frontend']) {
  await cp(join(source, entry), join(backend, entry), { recursive: true })
}
await symlink(join(source, 'node_modules'), join(backend, 'node_modules'), 'dir')

function start(name, args, cwd, extraEnv = {}) {
  const log = createWriteStream(join(output, `${name}.log`))
  const child = spawn(process.execPath, args, { cwd, env: { ...env, ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] })
  child.stdout.pipe(log, { end: false })
  child.stderr.pipe(log, { end: false })
  const done = new Promise(resolve => {
    child.once('exit', (code, signal) => { log.end(); resolve({ code, signal }) })
    child.once('error', error => { log.end(); resolve({ error }) })
  })
  const worker = { child, done, name }
  children.push(worker)
  return worker
}

async function waitForHttp(worker, url) {
  for (let attempt = 0; attempt < 160; attempt++) {
    if (worker.child.exitCode !== null || worker.child.signalCode !== null) break
    const response = await fetch(url, { signal: AbortSignal.timeout(1200) }).catch(() => null)
    if (response?.ok) return
    await delay(200)
  }
  throw new Error(`${worker.name} did not serve ${url}. See its verification log.`)
}

async function api(ctx, path, { method = 'GET', data, status = 200 } = {}) {
  const response = await ctx.fetch(origin.cms + '/api/v1' + path, { method, ...(data ? { data } : {}) })
  const expected = Array.isArray(status) ? status : [status]
  assert(expected.includes(response.status()), `${method} ${path} returned ${response.status()} (expected ${expected.join(' or ')}): ${await response.text()}`)
  return response.json()
}

async function signIn(ctx, username) {
  await api(ctx, '/carta/session')
  const session = await api(ctx, '/carta/login', { method: 'POST', data: { username, password } })
  assert.equal(session.account.username, username)
  return session
}

function draftPath(type, id, action = '') {
  return '/' + type + (id ? '/' + encodeURIComponent(id) : '') + action + '?aposMode=draft'
}

async function createPage(ctx, title, parentId) {
  return api(ctx, '/carta/pages', { method: 'POST', status: 201, data: { title, parentId, seoDescription: 'A Carta verification page.' } })
}

function rowForPage(tab, slug) {
  return tab.getByRole('row').filter({ has: tab.getByRole('cell', { name: slug, exact: true }) })
}

async function submitPageForm(tab, { title, expectedPath, expectedSlug = expectedPath, description }) {
  const dialog = tab.getByRole('dialog')
  const location = tab.url()
  await dialog.getByLabel('Title').fill(title)
  const generatedUrl = dialog.getByLabel('URL', { exact: true })
  assert.deepEqual(await generatedUrl.evaluate(input => ({
    value: input.value,
    disabled: input.disabled,
    readOnly: input.readOnly,
  })), { value: expectedPath, disabled: true, readOnly: true })
  if (description) await dialog.getByLabel('Search description').fill(description)
  const [response] = await Promise.all([
    tab.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/carta/pages' && response.request().method() === 'POST'),
    dialog.getByRole('button', { name: 'Submit', exact: true }).click(),
  ])
  assert.equal(Object.hasOwn(response.request().postDataJSON(), 'slug'), false)
  assert.equal(response.status(), 201, await response.text())
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(tab.url(), location)
  const page = await response.json()
  assert.equal(page.slug, expectedSlug)
  return page
}

function captureErrors(tab) {
  const errors = []
  tab.on('pageerror', error => errors.push(error.message))
  return errors
}

function readBodyPresentation(tab) {
  return tab.locator('body').evaluate(body => {
    const { backgroundColor, color, fontFamily, fontSize, margin } = getComputedStyle(body)
    return { backgroundColor, color, fontFamily, fontSize, margin }
  })
}

async function main(media) {
  const bootstrap = start('bootstrap', ['app.js', 'carta:bootstrap'], backend)
  assert.equal((await bootstrap.done).code, 0, 'The isolated bootstrap failed.')
  if (withHkr || withHkrMedia) {
    const task = withHkr ? 'hkr:seed' : 'hkr:seed-media-demo'
    for (const name of ['seed-hkr', 'repeat-seed-hkr']) {
      const manifest = withHkr ? [] : ['--manifest=' + join(output, name + '.json')]
      const seed = start(name, ['app.js', task, ...manifest], backend, {
        CARTA_HKR_MEDIA_SOURCE: join(root, 'apps/site/fixtures/hkr/media'),
      })
      assert.equal((await seed.done).code, 0, 'The HKR fixture seed failed. See ' + name + '.log.')
    }
    if (!withHkr) {
      assert.deepEqual(await readFile(join(output, 'seed-hkr.json')), await readFile(join(output, 'repeat-seed-hkr.json')))
      const repeated = await readFile(join(output, 'repeat-seed-hkr.log'), 'utf8')
      assert.match(repeated, /"uploaded":0,"matched":[1-9][0-9]*/)
    }
  }
  // Simulate a shared .env carrying the base URL of another local instance.
  const cms = start('apostrophe', ['app.js'], backend, { APOS_BASE_URL: origin.cms })
  await waitForHttp(cms, origin.cms + '/api/v1/carta/session')
  const site = start('astro', [siteEntry], join(root, 'apps/site'), { HOST: 'localhost', PORT: new URL(origin.site).port })
  await waitForHttp(site, origin.site)
  await assert.rejects(lstat(join(backend, 'public/uploads')), { code: 'ENOENT' })
  await assert.rejects(lstat(resolve(dirname(siteEntry), '../client/hkr/media')), { code: 'ENOENT' })

  const browser = await chromium.launch()
  const author = await request.newContext()
  const viewer = await request.newContext()
  const publisher = await request.newContext()
  const anonymous = await request.newContext()
  async function verifyStorage(admin) {
    let reconciliationRun = 0
    await verifyMedia({
      browser, admin, author, viewer, origin, output, media, api, draftPath, createPage, enterEditor,
      reconcile: () => start('reconcile-media-' + ++reconciliationRun, ['app.js', 'carta:reconcile-media'], backend).done,
    })
  }
  async function verifyEditorialMcp(admin) {
    const { verifyMcp } = await import('./verify-mcp.mjs')
    const account = await api(admin, '/carta/accounts', {
      method: 'POST', status: 201, data: { username: 'ream-mcp', title: 'Editorial MCP', role: 'publisher', password },
    })
    await verifyMcp({ origin, token: mcpToken, api: (path, options) => api(admin, path, options), account, withHkr })
  }
  try {
    if (withHkrMedia && !withHkr) {
      const admin = await request.newContext()
      try {
        await signIn(admin, 'admin')
        for (const [role, context] of [['author', author], ['viewer', viewer], ['publisher', publisher]]) {
          await api(admin, '/carta/accounts', {
            method: 'POST', status: 201, data: { username: role, title: role, role, password },
          })
          await signIn(context, role)
        }
        await verifyStorage(admin)
        if (withMcp) await verifyEditorialMcp(admin)
        const { verifyHkrMedia } = await import('./verify-hkr-media.mjs')
        await verifyHkrMedia({ browser, origin, publisher })
      } finally {
        await admin.dispose()
      }
      return
    }
    const staff = await browser.newContext({
      storageState: { cookies: [], origins: [{
        origin: origin.site,
        localStorage: [{ name: 'colorPreference', value: 'light' }],
      }] },
    })
    const editor = await staff.newPage()
    editor.setDefaultTimeout(12_000)
    await verifyFrontendStartup(editor)
    const errors = captureErrors(editor)
    const requestedPage = pagesUrl + '?pages.search=Home'
    assert.equal((await editor.goto(requestedPage)).status(), 200)
    await editor.waitForURL(url => url.origin + url.pathname === adminUrl + '/login')
    await editor.getByText('Admin Panel', { exact: true }).waitFor()
    assert.equal(await editor.title(), 'Admin Panel')
    const loginContent = editor.locator('[data-public-layout-content]')
    await loginContent.locator('img').evaluate(logo => logo.decode())
    const backgroundUrl = await loginContent.evaluate(content =>
      /^url\("(.*)"\)$/.exec(getComputedStyle(content.parentElement).backgroundImage)?.[1])
    assert(backgroundUrl, 'The Admin Panel login background must have an image URL.')
    await editor.evaluate(url => {
      const background = new Image()
      background.src = url
      return background.decode()
    }, backgroundUrl)
    const manifestUrl = adminUrl + '/site.webmanifest'
    assert.equal(await editor.locator('link[rel=manifest]').evaluate(link => link.href), manifestUrl)
    assert.equal((await (await editor.request.get(manifestUrl)).json()).name, 'Admin Panel')
    await editor.screenshot({ path: join(output, 'carta-login.png'), fullPage: true, animations: 'disabled' })
    await editor.getByLabel('Email').fill('admin@carta.test')
    await editor.getByLabel(/^Password/).fill(password)
    const submission = Promise.withResolvers()
    await editor.route('**/api/v1/carta/login', async route => {
      await submission.promise
      await route.continue()
    }, { times: 1 })
    try {
      await editor.getByRole('button', { name: 'Login', exact: true }).click()
      await verifyLoadingIndicator(editor.locator('form button:disabled'))
    } finally {
      submission.resolve()
    }
    await editor.waitForURL(requestedPage)
    await editor.getByRole('heading', { name: 'Pages' }).waitFor()
    await editor.getByText('Admin Panel', { exact: true }).waitFor()
    try {
      await verifyDesktopShell(editor)
    } catch (error) {
      await editor.screenshot({ path: join(output, 'shell-failure.png'), fullPage: true })
      throw error
    }
    const admin = editor.request

    const signedIn = await api(admin, '/carta/session')
    assert.equal(signedIn.account.role, 'administrator')
    const who = await api(admin, '/@apostrophecms/login/whoami')
    assert.equal(who.username, 'admin')
    assert.equal(who._id, signedIn.account.id)
    const roles = await api(admin, '/carta/roles')
    assert.deepEqual(roles.data.map(row => row.id), ['administrator', 'publisher', 'author', 'viewer'])

    const authorAccount = await verifyAccountForms(editor, admin)
    await api(admin, '/carta/accounts', {
      method: 'POST', status: 201, data: { username: 'viewer', title: 'Carta viewer', role: 'viewer', password },
    })
    await api(admin, '/carta/accounts', {
      method: 'POST', status: 201, data: { username: 'publisher', title: 'Carta publisher', role: 'publisher', password },
    })
    await signIn(publisher, 'publisher')
    await api(publisher, '/carta/accounts', { status: 403 })
    await api(publisher, '/carta/accounts/' + authorAccount.id, { status: 403 })
    await signIn(author, 'author')
    await signIn(viewer, 'viewer')
    await api(anonymous, '/carta/session')
    await verifyAnalyticsAccess(editor, { admin, publisher, author, viewer, anonymous })
    await api(anonymous, '/carta/pages', { status: 401 })
    await api(anonymous, '/carta/pages/tree', { status: 401 })
    await api(anonymous, '/carta/masters/projects', { status: 401 })
    await api(author, '/carta/masters/projects', { status: 403 })
    await api(viewer, '/carta/masters/articles', { status: 403 })
    await api(viewer, '/carta/accounts', { status: 403 })
    await api(viewer, '/carta/accounts/' + authorAccount.id, { status: 403 })
    await api(viewer, '/carta/roles', { status: 403 })
    await api(viewer, '/carta/pages', { method: 'POST', status: 403, data: { title: 'Denied' } })
    await api(author, '/@apostrophecms/user/' + signedIn.account.id, { status: [403, 404] })
    for (const path of ['/carta/masters/product', '/carta-cases', '/product', '/project', '/project-category']) {
      const response = await admin.get(origin.cms + '/api/v1' + path)
      assert.equal(response.status(), 404, path + ' should not be exposed by the foundation.')
    }
    const withoutCsrf = await request.newContext()
    try {
      await api(withoutCsrf, '/carta/login', { method: 'POST', status: 403, data: { username: 'admin', password } })
    } finally {
      await withoutCsrf.dispose()
    }

    const invalid = await api(admin, '/carta/pages', {
      method: 'POST', status: 400, data: { title: '' },
    })
    assert.deepEqual(invalid.issues[0].path, ['title'])
    await api(admin, '/carta/pages', { method: 'POST', status: 400, data: { title: 'Test', slug: '/override' } })
    const create = editor.getByRole('button', { name: 'Create', exact: true })
    const newPage = editor.getByRole('dialog', { name: 'New page', exact: true })
    await create.click()
    await newPage.getByLabel('Title').fill('Discard this draft')
    await newPage.getByRole('button', { name: 'Cancel', exact: true }).click()
    await newPage.waitFor({ state: 'hidden' })
    await create.and(editor.locator(':focus')).waitFor()
    await create.click()
    assert.equal(await newPage.getByLabel('Title').inputValue(), '')
    const content = await submitPageForm(editor, {
      title: 'Test', expectedPath: '/test', description: 'A Carta verification page.',
    })
    await create.and(editor.locator(':focus')).waitFor()
    await rowForPage(editor, content.slug).waitFor()
    assert.equal((await api(admin, '/carta/pages/' + content.id)).seoDescription, 'A Carta verification page.')
    await api(viewer, '/carta/pages/' + content.id, { status: 404 })
    const search = await api(admin, '/carta/pages?search=Test&limit=1&page=1&sort=desc')
    assert.equal(search.data[0].id, content.id)
    assert.deepEqual(search.meta, { total: 1, totalPage: 1, page: 1, pageSize: 1 })
    assert.equal((await api(viewer, '/carta/pages?search=Test')).data.length, 0)
    assert.equal((await fetch(origin.site + content.slug)).status, 404)
    await api(viewer, draftPath('@apostrophecms/page', content.id), { status: [401, 403, 404] })
    await api(viewer, draftPath('@apostrophecms/page', content.id), { method: 'PATCH', status: [401, 403, 404], data: { title: 'Denied' } })

    const draft = draftPath('@apostrophecms/page', content.id)
    await api(author, draft, { method: 'PATCH', status: 403, data: { _patches: [{ title: 'Denied' }] } })
    await api(author, draft, { method: 'PUT', status: 403, data: { title: 'Denied' } })
    await api(author, draft, { method: 'DELETE', status: 403 })
    await api(author, draftPath('@apostrophecms/page', content.id + ':en:draft', '/share'), { method: 'POST', status: 403, data: { share: true } })
    await api(author, '/carta/pages/' + content.id, { method: 'PUT', status: 403, data: { title: 'Denied', slug: content.slug } })
    const parentDraft = await api(admin, draft)
    assert.equal(parentDraft.title, content.title)
    await api(admin, '/carta/pages', {
      method: 'POST',
      data: { title: 'Missing parent', parentId: 'nonexistent-page' },
      status: 404,
    })
    await api(author, '/carta/pages', {
      method: 'POST',
      data: { title: 'Denied', parentId: content.id },
      status: 403,
    })

    await editor.getByRole('link', { name: 'Accounts', exact: true }).click()
    await editor.getByRole('row').filter({ hasText: 'Carta author' }).waitFor()
    await editor.getByRole('link', { name: 'Roles', exact: true }).click()
    const publisherRow = editor.getByRole('row').filter({ hasText: 'Publisher' })
    await publisherRow.waitFor()
    await editor.getByPlaceholder('Search...').fill('Publisher')
    await editor.waitForURL(url => url.searchParams.get('roles.search') === 'Publisher')
    await editor.getByRole('row').filter({ hasText: 'Administrator' }).waitFor({ state: 'hidden' })
    await publisherRow.waitFor()
    await editor.getByRole('link', { name: 'Pages', exact: true }).click()
    await editor.waitForURL(pagesUrl)
    await editor.reload()
    const parentRow = rowForPage(editor, content.slug)
    const addChild = parentRow.getByRole('button', { name: 'Add child page', exact: true })
    await addChild.locator('.ri-add-line').waitFor()
    assert.equal((await addChild.textContent()).trim(), '')
    await addChild.click()
    const newChild = editor.getByRole('dialog', { name: 'New child page', exact: true })
    await newChild.getByText(`Under ${content.title} (${content.slug})`, { exact: true }).waitFor()
    const repeated = await submitPageForm(editor, { title: 'Test', expectedPath: '/test/test' })
    await addChild.and(editor.locator(':focus')).waitFor()
    assert.equal((await api(admin, '/carta/pages/' + repeated.id)).slug, '/test/test')
    await rowForPage(editor, repeated.slug).waitFor()
    const child = await createPage(admin, 'Nested handbook', content.id)
    const tree = await api(admin, '/carta/pages/tree?search=Handbook')
    assert.equal(tree.data.find(row => row.id === child.id)?.parentId, content.id)
    assert.deepEqual((await api(viewer, '/carta/pages/tree?search=Handbook')).data, [])
    await editor.reload()
    const childRow = rowForPage(editor, child.slug)
    await childRow.waitFor()
    const disclosure = parentRow.getByRole('cell').first().locator('button[aria-expanded]')
    await disclosure.click()
    await childRow.waitFor({ state: 'hidden' })
    await disclosure.click()
    const desktop = editor.viewportSize()
    await editor.setViewportSize({ width: 375, height: 812 })
    const childTitle = childRow.getByRole('cell').first()
    await childTitle.scrollIntoViewIfNeeded()
    await editor.waitForFunction(() => {
      const row = [...document.querySelectorAll('tbody tr')].find(row => row.cells[0].textContent.includes('Nested handbook'))
      return row && row.cells[0].getBoundingClientRect().right <= row.cells[row.cells.length - 1].getBoundingClientRect().left
    })
    await editor.screenshot({ path: join(output, 'carta-mobile-pages.png'), animations: 'disabled' })
    await childRow.getByRole('link', { name: 'Edit', exact: true }).scrollIntoViewIfNeeded()
    await editor.setViewportSize(desktop)
    const visualLink = childRow.getByRole('link', { name: 'Open Editor' })
    await visualLink.locator('.ri-eye-line').waitFor()
    const visualUrl = new URL(await visualLink.getAttribute('href'), origin.site)
    assert.equal(visualUrl.origin + visualUrl.pathname, adminUrl + '/editor')
    assert.equal(visualUrl.searchParams.get('path'), child.slug)
    await editor.getByRole('button', { name: 'Columns', exact: true }).click()
    await editor.getByRole('switch', { name: 'URL', exact: true }).click()
    await editor.getByRole('columnheader', { name: 'URL' }).waitFor({ state: 'hidden' })
    await editor.getByRole('button', { name: 'Reset columns' }).click()
    await editor.keyboard.press('Escape')
    await editor.getByRole('columnheader', { name: 'URL' }).waitFor()
    const searchBox = editor.getByPlaceholder('Search...')
    await searchBox.fill('Handbook')
    await editor.waitForURL(url => url.searchParams.get('pages.search') === 'Handbook')
    await editor.reload()
    assert.equal(await searchBox.inputValue(), 'Handbook')
    await childRow.waitFor()
    await parentRow.waitFor()
    await editor.getByRole('row').filter({ hasText: 'Home' }).waitFor()
    await childRow.getByRole('link', { name: 'Edit', exact: true }).click()
    await editor.getByLabel('Search description').fill('Nested page settings.')
    await editor.getByRole('button', { name: 'Submit', exact: true }).click()
    await editor.waitForURL(url => url.origin + url.pathname === pagesUrl)
    assert.equal((await api(admin, '/carta/pages/' + child.id)).seoDescription, 'Nested page settings.')

    await editor.goto(pagesUrl)
    await parentRow.getByRole('link', { name: 'Edit', exact: true }).click()
    await editor.getByLabel('Search description').fill('Edited from Carta page settings.')
    await editor.getByRole('button', { name: 'Submit', exact: true }).click()
    await editor.waitForURL(pagesUrl)
    assert.equal((await api(admin, '/carta/pages/' + content.id)).seoDescription, 'Edited from Carta page settings.')
    const authorBrowser = await browser.newContext({ storageState: await author.storageState() })
    try {
      const draftTab = await authorBrowser.newPage()
      errors.push(...await editAsAuthor({ draftTab, content, admin, draft }))
    } finally {
      await authorBrowser.close()
    }
    assert.equal((await fetch(origin.site + content.slug)).status, 404)
    await api(author, draftPath('@apostrophecms/page', content.id, '/publish'), { method: 'POST', status: [403, 404], data: {} })

    const publisherBrowser = await browser.newContext({ storageState: await publisher.storageState() })
    try {
      const publication = await publisherBrowser.newPage()
      const publishErrors = captureErrors(publication)
      const frame = await enterEditor(publication, content)
      const menu = await frame.evaluate(() =>
        window.apos.adminBar.items.flatMap(item => (item.items || [item]).map(entry => entry.action)).sort())
      assert.deepEqual(menu, ['@apostrophecms/login-logout'])
      await frame.getByRole('heading', { name: 'Saved from Apostrophe' }).waitFor()
      const publish = publication.waitForResponse(response =>
        response.request().method() === 'POST' && response.url().includes('/publish') && response.ok())
      await frame.getByRole('button', { name: 'Publish', exact: true }).click()
      await publish
      await publication.goBack()
      await publication.waitForURL(pagesUrl)
      await publication.getByRole('row').filter({
        has: publication.getByRole('cell', { name: content.slug, exact: true }),
      }).getByText('Published').waitFor()
      await publication.screenshot({ path: join(output, 'carta-pages.png'), fullPage: true, animations: 'disabled' })
      errors.push(...publishErrors)
    } finally {
      await publisherBrowser.close()
    }
    const publicView = await browser.newPage()
    publicView.setDefaultTimeout(12_000)
    try {
      const browserDefaults = await readBodyPresentation(publicView)
      await api(publisher, draftPath('@apostrophecms/page', repeated.id, '/publish'), { method: 'POST', data: {} })
      assert.equal((await publicView.goto(origin.site + '/test/test')).status(), 200)
      assert.equal(await publicView.title(), repeated.title)
      assert.equal(await publicView.locator('body').innerText(), '')
      assert.deepEqual(await readBodyPresentation(publicView), browserDefaults)
      const manifests = await publicView.locator('link[rel=manifest]').evaluateAll(links => links.map(link => link.href))
      assert(!manifests.includes(manifestUrl))
      await publicView.goto(origin.site + content.slug)
      await publicView.getByRole('heading', { name: 'Saved from Apostrophe' }).waitFor()
      assert.equal(await publicView.locator('main p').innerText(), 'Written through the editor on Astro.\nSecond line.')
      assert.equal(await publicView.getByText('Back to Admin Panel', { exact: true }).count(), 0)
      assert.equal(await publicView.locator('link[rel=canonical]').getAttribute('href'), origin.site + content.slug)
      assert.equal(await publicView.locator('meta[name=description]').getAttribute('content'), 'Edited from Carta page settings.')
    } finally {
      await publicView.close()
    }
    await verifyPageRouteReservation(publisher)
    await verifyLocaleTrees(publisher, child)
    await verifyLocalization({ browser, author, publisher, content })
    await verifyStorage(admin)
    await verifyViewer({ browser, viewer, content })
    await verifyPageDeletion(editor, admin, author, publisher)
    if (withMcp) await verifyEditorialMcp(admin)
    if (withHkrMedia) {
      const { verifyHkrMedia } = await import('./verify-hkr-media.mjs')
      await verifyHkrMedia({ browser, origin, publisher })
    }
    if (withHkr) {
      const { verifyHkr } = await import('./verify-hkr.mjs')
      const { verifyHkrPages } = await import('./verify-hkr-pages.mjs')
      await verifyHkrPages({ browser, origin, output, backend })
      await verifyHkr({ browser, origin, adminUrl, output, publisher, backend })
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
      const range = new URLSearchParams({ startDate: today, endDate: today, form: 'project-inquiry' })
      const path = '/carta-analytics/acquisition?' + range
      const acquisition = await api(publisher, path)
      assert(acquisition.totals.current.submissions >= 1, 'The observed project form save must reach the dashboard.')
      assert(acquisition.submissions.every(row => row.form === 'project-inquiry'))
      assert(acquisition.submissions.some(row => row.page?.id && row.project))
      const organic = await api(publisher, path + '&channel=Organic%20Search')
      assert.equal(organic.totals.current.submissions, acquisition.totals.current.submissions)
      assert.equal(organic.totals.current.completions, 0)
    }
    await api(admin, '/carta/accounts/' + authorAccount.id, {
      method: 'PUT', data: { title: 'Carta author', role: 'viewer', active: true },
    })
    const reassigned = await api(author, '/carta/session')
    assert.equal(reassigned.account.role, 'viewer')
    assert.equal(reassigned.permissions.includes('pages.edit'), false)
    await api(author, draft, { method: 'PATCH', status: [403, 404], data: { title: 'Denied' } })
    await api(admin, '/carta/accounts/' + authorAccount.id, {
      method: 'PUT', data: { title: 'Carta author', role: 'author', active: false },
    })
    assert.equal((await api(author, '/carta/session')).account, null)
    await editor.getByRole('button', { name: 'Open account menu' }).click()
    await editor.getByRole('menuitem', { name: 'Keluar', exact: true }).click()
    await editor.getByRole('button', { name: 'Login', exact: true }).waitFor()
    await api(admin, '/carta/pages', { status: 401 })
    assert.deepEqual(errors, [])
    console.log('Verified Astro-hosted Admin Panel startup, Loom styles, sign-in and deep links, CMS route reservations, default account actions and role search, page creation dialogs with read-only generated URLs including /test/test, the Pages tree, native Astro editing and publication, localized drafts and public language links, role changes, access enforcement, asset round trips, and native media selection.')
  } finally {
    await Promise.all([browser.close(), author.dispose(), publisher.dispose(), viewer.dispose(), anonymous.dispose()])
  }
}

async function verifyAccountForms(tab, admin) {
  await tab.getByRole('link', { name: 'Accounts', exact: true }).click()
  await tab.getByRole('main').getByText('Create', { exact: true }).click()
  await tab.getByRole('heading', { name: 'Create account', exact: true }).waitFor()
  await tab.getByLabel(/^Name\b/).fill('Carta author')
  await tab.getByLabel(/^Username\b/).fill('author')
  await tab.getByRole('main').getByRole('combobox').click()
  await tab.getByRole('option', { name: 'Author', exact: true }).click()
  await tab.getByLabel(/^Password\b/).fill(password)
  const [created] = await Promise.all([
    tab.waitForResponse(response => response.url().endsWith('/api/v1/carta/accounts') && response.request().method() === 'POST'),
    tab.getByRole('button', { name: 'Submit', exact: true }).click(),
  ])
  assert.equal(created.status(), 201, await created.text())
  const account = await created.json()
  assert.equal(account.role, 'author')
  await tab.waitForURL(adminUrl + '/accounts')

  const row = tab.getByRole('row').filter({ hasText: 'Carta author' })
  const edit = row.getByRole('link', { name: 'Edit', exact: true })
  await edit.locator('.ri-edit-line').waitFor()
  await edit.click()
  await tab.waitForURL(adminUrl + '/accounts/' + account.id + '/edit')
  await tab.reload()
  await tab.getByRole('heading', { name: 'Edit account', exact: true }).waitFor()
  const username = tab.getByLabel(/^Username\b/)
  assert.equal(await username.inputValue(), 'author')
  assert.equal(await username.isDisabled(), true)
  await tab.getByLabel(/^Name\b/).fill('Carta author updated')
  await tab.getByRole('button', { name: 'Submit', exact: true }).click()
  await tab.waitForURL(adminUrl + '/accounts')
  await tab.getByRole('cell', { name: 'Carta author updated', exact: true }).waitFor()
  assert.equal((await api(admin, '/carta/accounts/' + account.id)).title, 'Carta author updated')
  await tab.getByRole('link', { name: 'Pages', exact: true }).click()
  await tab.waitForURL(pagesUrl)
  return account
}

async function verifyAnalyticsAccess(tab, { admin, publisher, author, viewer, anonymous }) {
  const sidebar = tab.getByRole('navigation', { name: 'Main navigation' })
  for (const [report, title] of [
    ['search', 'Search Performance'],
    ['acquisition', 'Acquisition & Conversions'],
  ]) {
    const path = '/carta-analytics/' + report
    await api(anonymous, path, { status: 401 })
    await api(viewer, path, { status: 403 })
    await api(author, path, { status: report === 'search' ? 200 : 403 })
    await api(publisher, path)
    await api(admin, path)
    await sidebar.getByRole('link', { name: title, exact: true }).click()
    await tab.waitForURL(adminUrl + '/dashboard/' + report)
    await tab.getByRole('heading', { name: title, exact: true }).waitFor()
  }
  await sidebar.getByRole('link', { name: 'Pages', exact: true }).click()
  await tab.waitForURL(pagesUrl)
}

async function verifyPageDeletion(tab, admin, author, publisher) {
  const create = (title, parentId) => api(publisher, '/carta/pages', { method: 'POST', status: 201, data: { title, parentId } })
  const parent = await create('Deletion example')
  const child = await create('Child', parent.id)
  const grandchild = await create('Grandchild', child.id)
  const draftChild = await create('Unpublished child', parent.id)
  for (const page of [parent, child, grandchild]) {
    await api(publisher, draftPath('@apostrophecms/page', page.id, '/publish'), { method: 'POST', data: {} })
    assert.equal((await fetch(origin.site + page.slug)).status, 200)
  }
  await api(author, '/carta/pages/' + parent.id, { method: 'DELETE', status: 403 })
  const home = (await api(admin, '/carta/pages/tree')).data.find(page => page.slug === '/')
  await api(publisher, '/carta/pages/' + home.id, { method: 'DELETE', status: 409 })
  await tab.goto(pagesUrl)
  const row = rowForPage(tab, parent.slug)
  await row.waitFor()
  const actions = await row.locator('[aria-label="Row actions"] :is(a, button)').evaluateAll(elements =>
    elements.map(element => element.getAttribute('aria-label')))
  assert.deepEqual(actions, ['Open Editor', 'Edit', 'Delete', 'Add child page', 'View analytics'])
  assert.equal(await rowForPage(tab, '/').getByRole('button', { name: 'Delete', exact: true }).count(), 0)
  const button = row.getByRole('button', { name: 'Delete', exact: true })
  const dialog = tab.getByRole('dialog', { name: 'Delete record?' })
  await button.click()
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await row.waitFor()
  await button.click()
  const deletion = tab.waitForResponse(response => response.request().method() === 'DELETE' &&
    new URL(response.url()).pathname.endsWith('/api/v1/carta/pages/' + parent.id))
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  const deleted = await deletion
  assert.equal(deleted.status(), 200, await deleted.text())
  await row.waitFor({ state: 'detached' })
  const tree = (await api(admin, '/carta/pages/tree')).data
  for (const page of [parent, child, grandchild, draftChild]) {
    assert(!tree.some(record => record.id === page.id))
    await api(admin, '/carta/pages/' + page.id, { status: 404 })
    assert.equal((await fetch(origin.site + page.slug)).status, 404)
  }
  assert.equal((await fetch(origin.site + '/test/test')).status, 200)
}

async function verifyLoadingIndicator(container) {
  const indicator = container.getByRole('progressbar', { name: 'Loading', exact: true })
  const shape = indicator.locator('svg')
  await shape.waitFor()
  assert(await shape.evaluate(svg => svg.getAnimations({ subtree: true }).some(animation => animation.playState === 'running')),
    'The loading indicator must animate while the request is pending.')
}

async function verifyFrontendStartup(tab) {
  const response = Promise.withResolvers()
  await tab.route('**/api/v1/carta/session', async route => {
    await response.promise
    await route.fulfill({ status: 503, json: { error: 'unavailable' } })
  }, { times: 1 })
  try {
    assert.equal((await tab.goto(adminUrl, { waitUntil: 'commit' })).status(), 200)
    await verifyLoadingIndicator(tab)
    await tab.screenshot({ path: join(output, 'carta-loading.png') })
  } finally {
    response.resolve()
  }
  await tab.getByRole('alert').getByRole('heading', { name: 'Something went wrong.' }).waitFor()
  assert.equal(await tab.getByRole('progressbar').count(), 0)
  assert.equal(await tab.locator('html').getAttribute('data-page-state'), 'error')

  const fonts = await tab.evaluate(async () => (await document.fonts.load('900 16px "Google Sans Flex"')).length)
  assert(fonts > 0, 'The Admin Panel font must load.')
}

async function verifyPageRouteReservation(publisher) {
  const reserved = await api(publisher, '/carta/pages', {
    method: 'POST', status: 400, data: { title: 'Admin' },
  })
  assert.equal(reserved.error, 'reserved-slug')
  await api(publisher, draftPath('@apostrophecms/page'), {
    method: 'POST', status: 400, data: { type: 'standard-page', title: 'Admin', slug: '/admin' },
  })

  const page = await createPage(publisher, 'Manage')
  assert.equal(page.slug, '/manage')
  const child = await createPage(publisher, 'Admin', page.id)
  assert.equal(child.slug, '/manage/admin')
  const reservedChild = await api(publisher, '/carta/pages/' + child.id, {
    method: 'PUT', status: 400, data: { title: child.title, slug: '/admin/nested' },
  })
  assert.equal(reservedChild.error, 'reserved-slug')

  const draft = draftPath('@apostrophecms/page', child.id)
  await api(publisher, draft, { method: 'PATCH', status: 400, data: { slug: '/admin/nested' } })
  await api(publisher, draft, { method: 'PATCH', status: 400, data: { _targetId: '_home', _position: 'firstChild' } })
  const unchanged = (await api(publisher, '/carta/pages/tree')).data.find(row => row.id === child.id)
  assert.equal(unchanged.slug, child.slug)
  assert.equal(unchanged.parentId, page.id)

  await api(publisher, draftPath('@apostrophecms/page', page.id, '/publish'), { method: 'POST', data: {} })
  const publicPage = await fetch(origin.site + page.slug)
  assert.equal(publicPage.status, 200)
  assert.match(await publicPage.text(), /<title>Manage<\/title>/)
}

async function verifySidebarMotion(sidebar) {
  const editorial = sidebar.getByRole('button', { name: 'Editorial', exact: true })
  const expanded = await editorial.evaluate(button => document.getElementById(button.getAttribute('aria-controls')).getBoundingClientRect().height)
  for (const opening of [false, true]) {
    const [start, middle, end] = await editorial.evaluate(async button => {
      const id = button.getAttribute('aria-controls')
      button.click()
      for (let frame = 0; frame < 10; frame++) {
        await new Promise(requestAnimationFrame)
        const group = document.getElementById(id)
        const animation = group?.getAnimations()[0]
        if (!animation) continue
        animation.pause()
        const heights = [0, 90, 180].map(time => {
          animation.currentTime = time
          return group.getBoundingClientRect().height
        })
        animation.finish()
        return heights
      }
      throw new Error('Sidebar group did not animate')
    })
    assert.equal(start, opening ? 0 : expanded)
    assert.equal(end, opening ? expanded : 0)
    assert(Math.abs(middle - expanded / 2) < expanded / 6, 'Sidebar must be in the middle third of its travel at 90 ms')
    if (!opening) await sidebar.getByRole('link', { name: 'Articles', exact: true }).waitFor({ state: 'detached' })
  }
}

async function verifyDesktopShell(tab) {
  const sidebar = tab.getByRole('navigation', { name: 'Main navigation' })
  await sidebar.getByRole('link', { name: 'Pages', exact: true }).waitFor()
  await verifySidebarMotion(sidebar)
  assert.equal(await sidebar.getByRole('link', { name: /^(Masters|Cases)$/ }).count(), 0)
  await tab.getByRole('navigation', { name: 'Breadcrumb' }).getByText('Pages', { exact: true }).waitFor()
  await verifyShellColors(tab, 'rgb(253, 252, 248)', 'rgb(208, 205, 198)')
  await tab.getByRole('button', { name: 'Open account menu' }).press('Enter')
  const theme = tab.getByRole('menuitem', { name: 'Mode Tampilan' })
  await theme.and(tab.locator(':focus')).waitFor()
  await tab.keyboard.press('ArrowDown')
  await tab.getByRole('menuitem', { name: 'Keluar' }).and(tab.locator(':focus')).waitFor()
  await tab.keyboard.press('ArrowUp')
  await tab.keyboard.press('Enter')
  await theme.waitFor({ state: 'hidden' })
  await verifyShellColors(tab, 'rgb(0, 0, 0)', 'rgb(54, 53, 50)')
  await tab.reload()
  await tab.getByRole('heading', { name: 'Pages' }).waitFor()
  await verifyShellColors(tab, 'rgb(0, 0, 0)', 'rgb(54, 53, 50)')
  await tab.getByRole('button', { name: 'Open account menu' }).click()
  await tab.getByRole('menuitem', { name: 'Mode Tampilan' }).click()
  await verifyShellColors(tab, 'rgb(253, 252, 248)', 'rgb(208, 205, 198)')
  await tab.keyboard.press('Escape')
  await tab.getByRole('button', { name: 'Open navigation' }).click()
  const search = tab.getByRole('searchbox', { name: 'Search navigation' })
  await search.fill('Roles')
  await search.press('Enter')
  await tab.waitForURL(adminUrl + '/roles')
  await tab.getByRole('heading', { name: 'Roles' }).waitFor()
  await sidebar.getByRole('link', { name: 'Pages', exact: true }).click()
  await tab.waitForURL(pagesUrl)
}

async function verifyShellColors(tab, surface, outline) {
  const colors = await tab.getByRole('main').evaluate(main => {
    const style = getComputedStyle(main)
    return { surface: style.backgroundColor, outline: style.borderTopColor }
  })
  assert.deepEqual(colors, { surface, outline }, 'Carta should render its theme on the Pages surface.')
}

async function enterEditor(tab, content) {
  tab.setDefaultTimeout(12_000)
  await tab.goto(pagesUrl)
  const edit = rowForPage(tab, content.slug).getByRole('link', { name: 'Open Editor' })
  const locked = tab.waitForResponse(response => {
    const request = response.request()
    return request.method() === 'PATCH' && request.url().includes(content.id) &&
      request.postDataJSON()?._advisoryLock?.lock === true && response.ok()
  })
  const [frame] = await Promise.all([openEditorInAdmin(tab, edit, adminUrl, content.slug), locked])
  return frame
}

async function editAsAuthor({ draftTab, content, admin, draft }) {
  const errors = captureErrors(draftTab)
  const refreshRequest = url => url.pathname === content.slug && url.searchParams.get('aposRefresh') === '1'
  const resumeRefresh = Promise.withResolvers()
  await draftTab.route(refreshRequest, async route => {
    await resumeRefresh.promise
    await route.continue()
  }, { times: 1 })
  const refreshing = draftTab.waitForRequest(req => refreshRequest(new URL(req.url())))
  async function verifyLoading() {
    try {
      await refreshing
      await draftTab.getByRole('status').filter({ hasText: 'Opening Editor…' }).waitFor()
      assert.equal(await draftTab.locator(editorFrameSelector).isVisible(), false)
      const busy = draftTab.frameLocator(editorFrameSelector).locator('#apos-busy .apos-busy')
      assert.equal(await busy.evaluate(element => getComputedStyle(element).backgroundColor), 'rgba(0, 0, 0, 0)')
      await draftTab.screenshot({ path: join(output, 'visual-editor-loading.png'), animations: 'disabled' })
    } finally {
      resumeRefresh.resolve()
    }
  }
  let [frame] = await Promise.all([enterEditor(draftTab, content), verifyLoading()])
  await draftTab.getByText('Opening Editor…', { exact: true }).waitFor({ state: 'hidden' })
  assert.equal(await frame.locator('#apos-busy .apos-busy').evaluate(element => getComputedStyle(element).opacity), '0')
  assert.equal(await frame.title(), content.title + ' | Editor')
  assert.equal(await frame.locator('main').getByRole('heading').count(), 0)
  assert.deepEqual((await api(admin, draft)).main.items, [])
  assert.equal(await frame.getByRole('button', { name: 'Publish', exact: true }).count(), 0)
  const conflict = await api(admin, draft, {
    method: 'PATCH', status: 409, data: { _advisoryLock: { lock: true, tabId: 'verify-competitor' } },
  })
  assert.equal(conflict.name, 'locked')
  assert.equal(conflict.data.username, 'author')

  const competingTab = await draftTab.context().newPage()
  try {
    await competingTab.goto(draftTab.url())
    await competingTab.frameLocator(editorFrameSelector)
      .getByText('Editing in Another Tab or Window', { exact: true }).waitFor()
    assert.equal(await competingTab.getByText('Opening Editor…', { exact: true }).isVisible(), false)
  } finally {
    await competingTab.close()
  }

  await frame.getByRole('button', { name: 'Add Content' }).click()
  await frame.getByText('Text block', { exact: true }).click()
  await frame.getByLabel('Heading').fill('Saved from Apostrophe')
  await draftTab.getByRole('navigation').getByRole('link', { name: 'Pages', exact: true }).filter({ visible: true }).first().click()
  await draftTab.getByText('Finish or close the active edit before leaving the Editor.').waitFor()
  assert.equal(new URL(draftTab.url()).pathname, '/admin/editor')
  await frame.getByLabel('Text', { exact: true }).fill('Written through the editor on Astro.\nSecond line.')
  const save = frame.getByRole('button', { name: 'Save Text block', exact: true })
  const saved = draftTab.waitForResponse(response =>
    response.request().method() === 'PATCH' && response.url().includes(content.id) &&
    response.request().postDataJSON()?._patches && response.ok())
  await save.click()
  await saved
  await save.waitFor({ state: 'hidden' })
  const stored = await api(admin, draft)
  assert.equal(stored.main.items[0].heading, 'Saved from Apostrophe')
  assert.equal(stored.updatedBy.username, 'author')

  await draftTab.reload()
  frame = await editorFrame(draftTab, content.slug)
  await frame.getByRole('heading', { name: 'Saved from Apostrophe' }).waitFor()
  const navigation = await frame.evaluate(() => ({
    actions: window.apos.adminBar.items.flatMap(item => (item.items || [item]).map(entry => entry.action)).sort(),
    pageTree: window.apos.adminBar.pageTree,
  }))
  assert.equal(navigation.pageTree, false)
  assert.deepEqual(navigation.actions, ['@apostrophecms/login-logout'])
  const toolbar = frame.getByRole('navigation', { name: 'Apostrophe Admin Bar' })
  const locale = toolbar.locator('[data-apos-test="localePickerTrigger"]')
  const preview = toolbar.getByRole('button', { name: 'Preview', exact: true })
  await locale.waitFor()
  const back = toolbar.getByRole('button', { name: 'Back to Admin Panel', exact: true })
  await back.waitFor()
  const backGroup = toolbar.locator('.editor-toolbar__back')
  assert.equal(await backGroup.evaluate(group => getComputedStyle(group).borderInlineEndWidth), '1px')
  assert.equal(await toolbar.locator('[data-apos-test="authenticatedUserMenuTrigger"]').count(), 0)
  assert.equal(await toolbar.locator('.apos-admin-bar__row').count(), 1)
  const localeBox = await locale.boundingBox()
  const previewBox = await preview.boundingBox()
  assert(Math.abs(localeBox.y + localeBox.height / 2 - previewBox.y - previewBox.height / 2) < 2,
    'The locale picker and preview control must share the desktop toolbar row.')
  await locale.click()
  await toolbar.getByRole('menuitemradio', { name: /^English\b/ }).waitFor()
  await locale.click()
  await toolbar.getByRole('menuitemradio', { name: /^English\b/ }).waitFor({ state: 'hidden' })
  await draftTab.screenshot({ path: join(output, 'visual-editor.png'), fullPage: true })
  const desktopViewport = draftTab.viewportSize()
  const pane = await draftTab.locator('.authenticated-shell main').boundingBox()
  const frameBox = await draftTab.locator(editorFrameSelector).boundingBox()
  assert(pane && frameBox && Math.abs(frameBox.width - pane.width) <= 2 && Math.abs(frameBox.height - pane.height) <= 2,
    'The Editor frame must fill the Admin Panel content pane.')
  await draftTab.setViewportSize({ width: 390, height: 844 })
  for (const control of [locale, preview]) {
    const box = await control.boundingBox()
    assert(box && box.x >= 0 && box.x + box.width <= 390, 'Editor controls must fit the mobile viewport.')
  }
  await draftTab.screenshot({ path: join(output, 'visual-editor-mobile.png'), fullPage: true })
  await draftTab.setViewportSize(desktopViewport)
  await back.click()
  await draftTab.waitForURL(pagesUrl)
  await draftTab.getByRole('heading', { name: 'Pages' }).waitFor()
  await draftTab.locator(editorFrameSelector).waitFor({ state: 'detached' })
  await api(admin, draft, {
    method: 'PATCH', data: { _advisoryLock: { lock: true, tabId: 'verify-competitor' } },
  })
  await api(admin, draft, {
    method: 'PATCH', data: { _advisoryLock: { lock: false, tabId: 'verify-competitor' } },
  })
  return errors
}

async function verifyLocaleTrees(publisher, child) {
  const page = await api(publisher, '/carta/pages?aposLocale=en-US', {
    method: 'POST', status: 201, data: { title: 'English only' },
  })
  assert.equal(page.slug, '/english-only')
  assert.equal(page.urlPath, '/en/english-only')
  const find = async locale => (await api(publisher, '/carta/pages/tree?aposLocale=' + locale))
    .data.some(row => row.id === page.id)
  assert.equal(await find('en-US'), true)
  assert.equal(await find('en'), false)

  const missingParent = await api(publisher, draftPath('@apostrophecms/page', child.id, '/localize'), {
    method: 'POST', status: 404, data: { toLocale: 'en-US' },
  })
  assert.equal(missingParent.data.parentNotLocalized, true)
}

async function verifyLocalization({ browser, author, publisher, content }) {
  const localize = draftPath('@apostrophecms/page', content.id, '/localize') + '&aposLocale=en'
  const targetDraft = draftPath('@apostrophecms/page', content.id) + '&aposLocale=en-US'
  const target = {
    title: 'English translation',
    slug: '/translated-page',
    heading: 'Edited English heading',
    body: 'This text appears only on the English page.',
  }
  const sourceUrl = origin.site + content.slug
  const targetPath = '/en' + target.slug
  const targetUrl = origin.site + targetPath

  const invalidLocale = await api(publisher, '/carta/pages?aposLocale=zz', {
    method: 'POST', status: 400, data: { title: 'Unknown language' },
  })
  assert.equal(invalidLocale.error, 'invalid-locale')
  const reservedPath = await api(publisher, '/carta/pages', {
    method: 'POST', status: 400, data: { title: 'EN' },
  })
  assert.equal(reservedPath.error, 'reserved-slug')
  await api(author, localize, { method: 'POST', status: [403, 404], data: { toLocale: 'en-US' } })
  const publicView = await browser.newPage()
  const editorContext = await browser.newContext({ storageState: await publisher.storageState() })
  try {
    const editor = await editorContext.newPage()
    editor.setDefaultTimeout(12_000)
    await localizeInEditor(editor, { editorUrl: sourceUrl + '?aposMode=draft&cartaEdit=1', targetLocale: 'English' })
    await editor.goto(pagesUrl)

    const localized = await api(publisher, targetDraft)
    assert.equal(localized.aposDocId, content.id)
    assert.equal(localized.aposLocale, 'en-US:draft')
    assert.equal(localized.title, content.title)
    assert.equal(localized.main.items[0].heading, 'Saved from Apostrophe')
    assert.equal((await fetch(origin.site + '/en' + content.slug)).status, 404)

    const language = editor.getByRole('combobox', { name: 'Content language' })
    await language.click()
    await editor.getByRole('option', { name: 'English', exact: true }).click()
    await editor.waitForURL(url => url.origin + url.pathname === pagesUrl && url.searchParams.get('aposLocale') === 'en-US')
    await rowForPage(editor, '/en' + content.slug).getByRole('link', { name: 'Edit', exact: true }).click()
    await editor.waitForURL(url => url.pathname.endsWith('/edit') && url.searchParams.get('aposLocale') === 'en-US')
    const slug = editor.getByRole('textbox', { name: 'URL', exact: true })
    await slug.locator('..').getByText('/en', { exact: true }).waitFor()
    assert.equal(await slug.inputValue(), content.slug)
    await editor.getByRole('textbox', { name: 'Title', exact: true }).fill(target.title)
    await slug.fill(target.slug)
    await editor.getByRole('button', { name: 'Submit', exact: true }).click()
    await editor.waitForURL(url => url.origin + url.pathname === pagesUrl && url.searchParams.get('aposLocale') === 'en-US')
    const targetRow = rowForPage(editor, targetPath)
    await targetRow.getByText(target.title, { exact: true }).waitFor()
    await language.getByText('English', { exact: true }).waitFor()

    await editor.getByRole('button', { name: 'Create', exact: true }).click()
    const independent = await submitPageForm(editor, {
      title: 'Independent English page',
      expectedPath: '/en/independent-english-page',
      expectedSlug: '/independent-english-page',
    })
    await rowForPage(editor, independent.urlPath).waitFor()
    await api(publisher, '/carta/pages/' + independent.id, { status: 404 })

    assert.equal((await publicView.goto(targetUrl)).status(), 404)
    await publicView.getByRole('heading', { name: 'Page not found', exact: true }).waitFor()
    assert.equal(await publicView.locator('html').getAttribute('lang'), 'en')

    const targetLink = publicView.getByRole('navigation', { name: 'Bahasa', exact: true })
      .getByRole('link', { name: 'English', exact: true })
    const sourceLink = publicView.getByRole('navigation', { name: 'Language', exact: true })
      .getByRole('link', { name: 'Bahasa Indonesia', exact: true })
    assert.equal((await publicView.goto(sourceUrl)).status(), 200)
    assert.equal(await targetLink.count(), 0)
    assert.equal(await publicView.locator('link[rel=alternate][hreflang=en]').count(), 0)

    const frame = await openEditorInAdmin(editor, targetRow.getByRole('link', { name: 'Open Editor', exact: true }), adminUrl, targetPath)
    assert.equal(await frame.title(), target.title + ' | Editor')
    assert.equal(await frame.locator('html').getAttribute('lang'), 'en')

    const sourceHeading = frame.getByRole('heading', { name: 'Saved from Apostrophe', exact: true })
    const widget = frame.locator('[data-apos-test="widget:text-block"]').filter({ has: sourceHeading })
    await widget.click()
    await widget.getByRole('button', { name: 'Edit', exact: true }).click()
    await frame.getByLabel('Heading').fill(target.heading)
    await frame.getByLabel('Text', { exact: true }).fill(target.body)
    const save = frame.getByRole('button', { name: 'Save Text block', exact: true })
    await Promise.all([
      editor.waitForResponse(response => response.request().method() === 'PATCH' &&
        response.url().includes(content.id) && response.request().postDataJSON()?._patches && response.ok()),
      save.click(),
    ])
    await save.waitFor({ state: 'hidden' })
    await frame.getByRole('heading', { name: target.heading, exact: true }).waitFor()
    const published = editor.waitForResponse(response =>
      response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/publish') && response.ok())
    await frame.getByRole('button', { name: 'Publish', exact: true }).click()
    await published
    await editor.goBack()
    await editor.waitForURL(url => url.origin + url.pathname === pagesUrl && url.searchParams.get('aposLocale') === 'en-US')
    await targetRow.getByText('Published', { exact: true }).waitFor()
    await language.getByText('English', { exact: true }).waitFor()
    await editor.screenshot({ path: join(output, 'carta-pages-english.png'), fullPage: true, animations: 'disabled' })

    assert.equal((await publicView.reload()).status(), 200)
    assert.equal(await targetLink.evaluate(link => link.href), targetUrl)
    await targetLink.click()
    await publicView.waitForURL(targetUrl)
    assert.equal(await publicView.title(), target.title)
    await publicView.getByRole('heading', { name: target.heading, exact: true }).waitFor()
    assert.equal(await publicView.locator('main p').innerText(), target.body)
    assert.equal(await publicView.locator('html').getAttribute('lang'), 'en')
    assert.equal(await publicView.locator('link[rel=canonical]').getAttribute('href'), targetUrl)
    assert.equal(await publicView.locator('link[rel=alternate][hreflang=id]').getAttribute('href'), sourceUrl)
    assert.equal(await publicView.locator('link[rel=alternate][hreflang=en]').getAttribute('href'), targetUrl)
    await publicView.screenshot({ path: join(output, 'public-page-english.png'), fullPage: true, animations: 'disabled' })

    assert.equal(await sourceLink.evaluate(link => link.href), sourceUrl)
    await sourceLink.click()
    await publicView.waitForURL(sourceUrl)
    assert.equal(await publicView.title(), content.title)
    await publicView.getByRole('heading', { name: 'Saved from Apostrophe', exact: true }).waitFor()
    assert.equal(await publicView.locator('main p').innerText(), 'Written through the editor on Astro.\nSecond line.')
    assert.equal(await publicView.locator('html').getAttribute('lang'), 'id')
    assert.equal(await publicView.locator('link[rel=canonical]').getAttribute('href'), sourceUrl)
    assert.equal(await publicView.locator('link[rel=alternate][hreflang=id]').getAttribute('href'), sourceUrl)
    assert.equal(await publicView.locator('link[rel=alternate][hreflang=en]').getAttribute('href'), targetUrl)
  } catch (error) {
    const tab = editorContext.pages()[0]
    if (tab) await tab.screenshot({ path: join(output, 'localization-failure.png') })
    throw error
  } finally {
    await Promise.all([publicView.close(), editorContext.close()])
  }
}

async function verifyViewer({ browser, viewer, content }) {
  const context = await browser.newContext({ storageState: await viewer.storageState() })
  try {
    const tab = await context.newPage()
    tab.setDefaultTimeout(12_000)
    await tab.goto(pagesUrl)
    await rowForPage(tab, content.slug).waitFor()
    assert.equal(await tab.getByRole('link', { name: 'Open Editor' }).count(), 0)
    assert.equal(await tab.getByRole('button', { name: 'Add child page' }).count(), 0)
    assert.equal(await tab.getByRole('button', { name: 'Create', exact: true }).count(), 0)
    assert.equal(await tab.getByRole('link', { name: 'Accounts', exact: true }).count(), 0)
    for (const path of ['/accounts/new', '/pages/' + content.id + '/edit', '/editorial/articles/new', '/dashboard/acquisition']) {
      await tab.goto(adminUrl + path)
      await tab.waitForURL(pagesUrl)
      await rowForPage(tab, content.slug).waitFor()
    }
    await tab.setViewportSize({ width: 390, height: 844 })
    await tab.goto(pagesUrl + '?pages.search=Test')
    await tab.getByText('Current menu: Pages', { exact: true }).waitFor({ state: 'attached' })
    const open = tab.getByRole('button', { name: 'Open navigation' })
    await open.click()
    await tab.getByRole('dialog', { name: 'Menu' }).getByText('Admin Panel', { exact: true }).waitFor()
    const mobile = tab.getByRole('navigation', { name: 'Mobile navigation' })
    await mobile.getByRole('link', { name: 'Pages', exact: true }).waitFor()
    assert.equal(await mobile.getByRole('link', { name: 'Accounts', exact: true }).count(), 0)
    await tab.screenshot({ path: join(output, 'carta-mobile-navigation.png'), fullPage: true, animations: 'disabled' })
    await tab.keyboard.press('Escape')
    await tab.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Open navigation')
    await open.click()
    await mobile.getByRole('link', { name: 'Pages', exact: true }).click()
    await tab.waitForURL(pagesUrl)
    await tab.goto(origin.site + content.slug + '?aposMode=draft&cartaEdit=1')
    assert.equal(await tab.getByRole('button', { name: 'Add Content' }).count(), 0)
    assert.equal(await tab.getByText('Back to Admin Panel', { exact: true }).count(), 0)
    if (await tab.locator('meta[name=robots]').count()) {
      assert.equal(await tab.locator('meta[name=robots]').getAttribute('content'), 'noindex')
    }
  } finally {
    await context.close()
  }
}

const media = await startDisposableMedia(output)
Object.assign(env, media.env)
try {
  await main(media)
} finally {
  for (const { child } of children) if (child.exitCode === null && child.signalCode === null) child.kill()
  await Promise.all(children.map(({ done }) => done))
  await media.dispose()
}
