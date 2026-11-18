import * as c from '@carta/contracts'
import { contentQueryFor, endpoint, escapeSearch, notFound, parse, queryFor, RequestError, resultPage, routeId } from '../../lib/http.js'
import { may, pageTypes, policies, policyFor, reservedSlugs } from '../../lib/policy.js'
import { masterRoutes } from '../../lib/masters.js'

function accountFor(user) {
  return { id: user._id, username: user.username, title: user.title, role: user.cartaRole, active: !user.disabled }
}

async function findAccount(self, admin, id) {
  const user = await self.apos.user.find(admin, { _id: id, cartaRole: { $in: c.roles.options } }).toObject()
  if (!user) throw notFound()
  return user
}

function sessionFor(user) {
  const policy = policyFor(user)
  return {
    account: policy ? accountFor(user) : null,
    permissions: policy?.permissions || [],
  }
}

function contentLocaleFor(self, name) {
  const { label, prefix } = self.apos.i18n.locales[name]
  return { name, label: label || name, prefix: prefix || '' }
}

function isReservedPageSlug(self, req, slug) {
  const [, firstSegment] = slug.split('/', 2)
  const firstPath = '/' + firstSegment
  return reservedSlugs.has(firstPath) || (!self.apos.i18n.locales[req.locale].prefix &&
    Object.values(self.apos.i18n.locales).some(({ prefix }) => prefix === firstPath))
}

function pageFor(self, req, doc) {
  return {
    id: doc.aposDocId,
    locale: contentLocaleFor(self, req.locale),
    title: doc.title,
    slug: doc.slug,
    urlPath: (self.apos.i18n.locales[req.locale].prefix || '') + doc.slug,
    published: !!doc.lastPublishedAt || doc.aposMode === 'published',
    modified: !!doc.modified,
    seoDescription: doc.seoDescription || '',
    canEdit: self.apos.permission.can(req, 'edit', doc, 'draft'),
    canDelete: !doc.parkedId && doc.slug !== '/' && may(req, 'pages.manage'),
  }
}

function searchPages(self, req, cursor, search) {
  if (!search) return cursor
  const { prefix } = contentLocaleFor(self, req.locale)
  if (!prefix || (search !== prefix && !search.startsWith(prefix + '/'))) return cursor.search(search)
  const slug = search.slice(prefix.length)
  if (slug === '' || slug === '/') return cursor.and({ slug: '/' })
  return cursor.and({ slug: new RegExp('^' + escapeSearch(slug)) })
}

function pageReadRequest(req) {
  return req.clone({ mode: may(req, 'pages.edit') ? 'draft' : 'published' })
}

async function readPageTree(self, req, { search, sort, sort_by }) {
  const readReq = pageReadRequest(req)
  const find = () => self.apos.doc.find(readReq, { type: { $in: pageTypes } })
    .archived(false)
    .areas(false)
    .relationships(false)
  const cursor = find()
  if (search) {
    const matches = await searchPages(self, readReq, find(), search).project({ path: 1, type: 1, visibility: 1 }).toArray()
    const paths = new Set()
    for (const match of matches) {
      let path = match.path
      while (path && !paths.has(path)) {
        paths.add(path)
        const slash = path.lastIndexOf('/')
        path = slash === -1 ? '' : path.slice(0, slash)
      }
    }
    if (!paths.size) return { data: [] }
    cursor.and({ path: { $in: [...paths] } })
  }
  const docs = await cursor
    .sort(sort_by === 'title' ? { title: sort === 'asc' ? 1 : -1, _id: 1 } : { rank: 1, _id: 1 })
    .project({
      aposDocId: 1, aposMode: 1, lastPublishedAt: 1, level: 1, modified: 1,
      parkedId: 1, path: 1, seoDescription: 1, slug: 1, title: 1, type: 1, visibility: 1,
    })
    .toArray()
  const idsByPath = new Map(docs.map(doc => [doc.path, doc.aposDocId]))
  return {
    data: docs.map(doc => ({
      ...pageFor(self, readReq, doc),
      parentId: doc.level > 0 && doc.path ? idsByPath.get(self.apos.page.getParentPath(doc)) ?? null : null,
    })),
  }
}

async function findPage(self, req, id) {
  const doc = await self.apos.doc.find(req, { aposDocId: id, type: { $in: pageTypes } }).archived(false).toObject()
  if (!doc) throw notFound()
  return doc
}

function bootstrapAccountName() {
  return c.username.parse(process.env.CARTA_BOOTSTRAP_USERNAME || 'admin')
}

export default {
  options: { alias: 'carta' },
  init(self) {
    self.enableBrowserData()
  },
  extendMethods(self) {
    return {
      getBrowserData(superGetBrowserData, req) {
        const canEditPages = req.user && self.apos.permission.can(req, 'edit', '@apostrophecms/any-page-type', 'draft')
        const webOrigin = process.env.CARTA_WEB_ORIGIN || 'http://localhost:5173'
        const listUrl = path => {
          const url = new URL(path, webOrigin)
          if (req.locale !== self.apos.i18n.defaultLocale) url.searchParams.set('aposLocale', req.locale)
          return url.href
        }
        return {
          ...superGetBrowserData(req),
          ...(canEditPages && { pagesUrl: listUrl('/pages') }),
          ...(may(req, 'masters.manage') && { articlesUrl: listUrl('/masters/articles') }),
        }
      },
    }
  },
  methods(self) {
    return {
      async addAccount(input, email) {
        const admin = self.apos.task.getReq()
        if (await self.apos.user.safe.findOne({ username: input.username })) {
          throw new RequestError(409, 'username-taken', 'That username is already in use.', [
            { path: ['username'], message: 'Choose another username.' },
          ])
        }
        const user = self.apos.user.newInstance()
        Object.assign(user, { ...input, ...(email ? { email } : {}), role: 'guest', cartaRole: input.role })
        try {
          await self.apos.user.insert(admin, user)
        } catch (error) {
          if (!(await self.apos.user.safe.findOne({ username: input.username }))) throw error
          throw new RequestError(409, 'username-taken', 'That username is already in use.')
        }
        return accountFor(user)
      },
    }
  },
  tasks(self) {
    return {
      bootstrap: {
        usage: 'Provision the initial administrator.',
        async task() {
          const username = bootstrapAccountName()
          const email = c.email.parse(process.env.CARTA_BOOTSTRAP_EMAIL || `${username}@carta.test`)
          const req = self.apos.task.getReq()
          const existing = await self.apos.user.find(req, { username }).toObject()
          if (existing) {
            if (existing.cartaRole !== 'administrator' || existing.disabled) throw new Error('The bootstrap username is already assigned.')
            if (!existing.email) {
              existing.email = email
              await self.apos.user.update(req, existing)
            }
            return
          }
          await self.addAccount(c.accountInput.parse({
            username,
            title: 'Administrator',
            password: process.env.CARTA_BOOTSTRAP_PASSWORD,
            role: 'administrator',
          }), email)
        },
      },
    }
  },
  routes(self) {
    const masters = masterRoutes(self)
    return {
      get: {
        'masters/:kind': masters.list,
        'master-families/:kind': masters.families,
        'masters/:kind/:id': masters.detail,
        session: endpoint(c.session, null, req => sessionFor(req.user)),
        roles: endpoint(c.collection(c.role), 'accounts.manage', req => {
          const search = parse(c.roleQuery, req.query).search.toLowerCase()
          const rows = Object.entries(policies)
            .map(([id, policy]) => ({ id, title: policy.title, permissions: policy.permissions }))
            .filter(role => [role.title.toLowerCase(), ...role.permissions].some(value => value.includes(search)))
          return resultPage(rows, rows.length, { page: 1, limit: c.roles.options.length })
        }),
        accounts: endpoint(c.collection(c.account), 'accounts.manage', async req => {
          const query = queryFor(req)
          const cursor = self.apos.user.find(self.apos.task.getReq(), { cartaRole: { $in: c.roles.options } })
            .sort({ title: query.sort === 'asc' ? 1 : -1, _id: 1 })
            .perPage(query.limit)
            .page(query.page)
          if (query.search) cursor.search(query.search)
          const total = await cursor.toCount()
          return resultPage((await cursor.toArray()).map(accountFor), total, query)
        }),
        'accounts/:id': endpoint(c.account, 'accounts.manage', async req => {
          const account = await findAccount(self, self.apos.task.getReq(), routeId(req, c.id))
          return accountFor(account)
        }),
        pages: endpoint(c.collection(c.page), 'pages.read', async req => {
          const query = contentQueryFor(req, c.contentListQuery)
          const readReq = pageReadRequest(req)
          const cursor = self.apos.doc.find(readReq, { type: { $in: pageTypes } })
            .archived(false)
            .sort({ title: query.sort === 'asc' ? 1 : -1, _id: 1 })
            .perPage(query.limit)
            .page(query.page)
          searchPages(self, readReq, cursor, query.search)
          const total = await cursor.toCount()
          return resultPage((await cursor.toArray()).map(doc => pageFor(self, readReq, doc)), total, query)
        }),
        'pages/tree': endpoint(c.pageTree, 'pages.read', req => readPageTree(self, req, contentQueryFor(req, c.pageTreeQuery))),
        'locales': endpoint(c.contentLocales, 'pages.read', req => ({
          defaultLocale: self.apos.i18n.defaultLocale,
          locales: Object.keys(self.apos.i18n.filterPrivateLocales(req, self.apos.i18n.locales))
            .map(name => contentLocaleFor(self, name)),
        })),
        'pages/:id': endpoint(c.page, 'pages.read', async req => {
          contentQueryFor(req)
          const readReq = pageReadRequest(req)
          const page = await findPage(self, readReq, routeId(req, c.id))
          return pageFor(self, readReq, page)
        }),
        'assets/:id': endpoint(c.attachment, 'pages.edit', async req => {
          const attachment = await self.apos.attachment.db.findOne({ _id: routeId(req, c.id), archived: { $ne: true } })
          if (!attachment) throw notFound()
          return self.apos.attachment.annotateAttachment(attachment)
        }),
      },
      post: {
        'masters/:kind': masters.create,
        'masters/:kind/:id/localize': masters.localize,
        login: endpoint(c.session, null, async req => {
          const credentials = parse(c.loginInput, req.body)
          const identity = 'username' in credentials ? credentials.username : credentials.email
          const login = self.apos.login
          const safeUser = await self.apos.user.safe.findOne('username' in credentials ? { username: identity } : { email: identity })
          const attemptKey = safeUser?.username || identity
          const { cachedAttempts, reached } = await login.checkLoginAttempts(attemptKey)
          if (reached) throw new RequestError(429, 'login-rate-limit', 'Too many attempts. Try again later.')
          const user = await login.verifyLogin(identity, credentials.password, cachedAttempts, req.ip)
          if (!policyFor(user)) {
            await login.addLoginAttempt(attemptKey, cachedAttempts)
            throw new RequestError(401, 'invalid-credentials', 'The email or password is incorrect.')
          }
          await login.passportLogin(req, user)
          await login.clearLoginAttempts(attemptKey)
          return sessionFor(user)
        }),
        logout: endpoint(c.session, null, async req => {
          if (req.session) await new Promise((resolve, reject) => req.session.destroy(error => error ? reject(error) : resolve()))
          req.res.clearCookie(self.apos.modules['@apostrophecms/express'].sessionOptions.name)
          req.res.clearCookie(`${self.apos.shortName}.loggedIn`)
          return sessionFor(null)
        }),
        accounts: endpoint(c.account, 'accounts.manage', async req => {
          const account = await self.addAccount(parse(c.accountInput, req.body))
          req.res.status(201)
          return account
        }),
        pages: endpoint(c.page, 'pages.manage', async req => {
          contentQueryFor(req)
          const { parentId, ...input } = parse(c.pageCreate, req.body)
          const draft = req.clone({ mode: 'draft' })
          const page = await self.apos.page.withLock(draft, async () => {
            const parent = parentId === undefined ? undefined : await findPage(self, draft, parentId)
            const slug = c.pagePathFromTitle(input.title, parent?.slug)
            if (isReservedPageSlug(self, draft, slug)) {
              throw new RequestError(400, 'reserved-slug', 'Choose a different title.', [
                { path: ['title'], message: 'This title generates a reserved URL.' },
              ])
            }
            draft.body = {
              ...input,
              slug,
              type: parent?.type === 'hkr-page' ? 'hkr-page' : 'standard-page',
              ...(parent ? { _targetId: parent._id, _position: 'lastChild' } : {}),
            }
            return self.apos.page.restApiRoutes.post(draft)
          })
          req.res.status(201)
          return pageFor(self, draft, page)
        }),
      },
      delete: {
        'masters/:kind/:id': masters.delete,
        'pages/:id': endpoint(c.deletion, 'pages.manage', async req => {
          contentQueryFor(req)
          const draft = req.clone({ mode: 'draft' })
          await self.apos.page.withLock(draft, async () => {
            const page = await findPage(self, draft, routeId(req, c.id))
            if (page.parkedId || page.slug === '/') {
              throw new RequestError(409, 'protected-page', 'This page cannot be deleted.')
            }
            await self.apos.page.move(draft, page._id, '_archive', 'lastChild')
          })
          return { deleted: true }
        }),
      },
      put: {
        'masters/:kind/:id': masters.update,
        'pages/:id': endpoint(c.page, 'pages.manage', async req => {
          contentQueryFor(req)
          const id = routeId(req, c.id)
          const input = parse(c.pageSettings, req.body)
          const draft = req.clone({ mode: 'draft', body: input })
          const current = await findPage(self, draft, id)
          if (isReservedPageSlug(self, draft, input.slug) || (current.slug === '/') !== (input.slug === '/')) {
            throw new RequestError(400, 'reserved-slug', 'Choose a valid URL for this page.')
          }
          const updated = await self.apos.page.restApiRoutes.patch(draft, id)
          return pageFor(self, draft, updated)
        }),
        'accounts/:id': endpoint(c.account, 'accounts.manage', async req => {
          const id = routeId(req, c.id)
          const { title, role, active, password } = parse(c.accountUpdate, req.body)
          const admin = self.apos.task.getReq()
          const user = await findAccount(self, admin, id)
          if (user.username === bootstrapAccountName() && (!active || role !== 'administrator')) {
            throw new RequestError(409, 'bootstrap-account', 'Keep the initial administrator active.')
          }
          Object.assign(user, { title, cartaRole: role, disabled: !active })
          if (password) user.password = password
          if (!active) user.loginInvalidBefore = Date.now()
          await self.apos.user.update(admin, user)
          return accountFor(user)
        }),
      },
    }
  },
}
