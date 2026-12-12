import { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import * as c from '@carta/contracts'
import { may, pageTypes } from './policy.js'
import { masterPieceFields, masterTypes } from './masters.js'
import { createPage, findPage, isReservedPageSlug, requireMovablePage } from './pages.js'
import { parse, RequestError } from './http.js'
import { editorialFields, revisionFor, widgetPatch, widgetSchemaFor, withDraft } from './mcp-content.js'

const pieceKinds = Object.fromEntries(Object.entries(masterTypes).map(([kind, type]) => [type, kind]))
const pieceTypes = Object.keys(pieceKinds)
const editorialTypes = [...pageTypes, ...pieceTypes]
const contentTypes = [...editorialTypes, '@apostrophecms/image', '@apostrophecms/file']
const contentType = z.enum(contentTypes)
const pageType = z.enum(pageTypes.filter(type => type !== '@apostrophecms/home-page'))
const documentId = z.string().min(1).max(150).regex(/^[A-Za-z0-9_-]+$/).describe('Document ID returned by ream_search_content or ream_get_content.')
const widgetId = documentId.describe('Stable ID of an area or widget in the current draft.')
const revision = z.string().regex(/^[a-f0-9]{64}$/).describe('Revision returned by ream_get_content in draft mode.')
const mode = z.enum(['published', 'draft']).default('published').describe('Choose draft to inspect changes before editing or publishing.')
const widgetFields = z.record(z.string().min(1).max(120), z.unknown()).describe('Named widget fields. Relationship fields take arrays of document IDs.')
const areaLocator = { areaId: widgetId.optional().describe('Omit to use the main page or article body area.') }
const placement = { beforeId: widgetId.optional().describe('Place before this widget in the same area. Omit to append.') }
const widgetChanges = z.array(z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('insert'), ...areaLocator, ...placement, type: z.string().min(1).max(120), fields: widgetFields }),
  z.strictObject({ action: z.literal('edit'), ...areaLocator, widgetId, fields: widgetFields }),
  z.strictObject({ action: z.literal('move'), ...areaLocator, ...placement, widgetId }),
  z.strictObject({ action: z.literal('remove'), ...areaLocator, widgetId }),
])).min(1).max(20).describe('Ordered widget changes. The entire list is validated before the draft is saved.')
const pieceEditFields = Object.fromEntries(Object.entries(c.masterInputs).map(([kind, schema]) => [kind,
  z.strictObject(Object.fromEntries(Object.entries(schema.shape).map(([key, field]) => [key, field.optional()]))),
]))
const pieceCreate = z.discriminatedUnion('type', pieceTypes.map(type => z.strictObject({
  type: z.literal(type),
  fields: c.masterInputs[pieceKinds[type]],
  ...(type === masterTypes.articles ? { widgets: widgetChanges.optional() } : {}),
})))
const pieceEdit = z.discriminatedUnion('type', pieceTypes.map(type => z.strictObject({
  type: z.literal(type),
  fields: pieceEditFields[pieceKinds[type]].optional().describe('Only the fields to change.'),
  ...(type === masterTypes.articles ? {
    widgets: widgetChanges.optional(),
    addCategoryIds: z.array(documentId).min(1).max(30).optional(),
    removeCategoryIds: z.array(documentId).min(1).max(30).optional(),
  } : {}),
})))
const summary = z.object({
  id: documentId,
  type: contentType,
  title: z.string(),
  locale: z.string(),
  mode: z.enum(['draft', 'published']),
  revision,
  path: z.string().nullable(),
  parentId: documentId.nullable(),
  published: z.boolean(),
  modified: z.boolean(),
  editorUrl: z.string().nullable(),
})
const mutationResult = z.object({
  document: summary.optional(),
  archivedId: documentId.optional(),
  locale: z.string().optional(),
  changed: z.array(z.string()).optional(),
})
const visibleFields = {
  'hkr-article': ['slug', 'visibility', 'publishedOn', 'excerpt', 'thumbnail', '_coverImage', 'externalUrl', '_categories', 'body'],
  'hkr-article-category': ['slug', 'visibility', 'description'],
  'hkr-project': ['slug', 'visibility', 'description', 'image', 'sourcePath', 'location', '_category'],
  'hkr-project-category': ['slug', 'visibility', 'code'],
  '@apostrophecms/image': ['slug', 'attachment', 'alt', 'credit', 'creditUrl', '_tags'],
  '@apostrophecms/file': ['slug', 'attachment', 'description', '_tags'],
}
const pageFields = ['slug', 'visibility', 'seoDescription', 'hideNavbar', 'hideFooter', 'navigationGroup', 'main']

function contentSummary(apos, req, doc) {
  const site = new URL(req.baseUrl)
  const documentUrl = doc._url ? URL.parse(doc._url, site) : null
  const path = apos.page.isPage(doc)
    ? `${apos.i18n.locales[req.locale].prefix ?? ''}${doc.slug}`
    : documentUrl?.origin === site.origin ? documentUrl.pathname : null
  const isDraft = doc.aposMode === 'draft'
  const editor = isDraft && path ? new URL(`${c.adminPath}/editor`, req.baseUrl) : null
  if (editor) editor.searchParams.set('path', path)
  return {
    id: doc.aposDocId ?? doc._id,
    type: doc.type,
    title: doc.title ?? '',
    locale: req.locale,
    mode: isDraft ? 'draft' : 'published',
    revision: revisionFor(doc),
    path,
    parentId: doc.path?.split('/').at(-2) ?? null,
    published: !!doc.lastPublishedAt || !isDraft,
    modified: !!doc.modified,
    editorUrl: editor?.href ?? null,
  }
}

function contentView(apos, req, doc, widgetType) {
  const manager = apos.doc.getManager(doc.type)
  const names = visibleFields[doc.type] ?? pageFields
  const schema = manager.schema.filter(field => names.includes(field.name))
  const areas = schema.filter(field => field.type === 'area').map(field => ({
    field: field.name,
    widgetTypes: Object.keys(apos.area.getWidgets(field.options ?? {})),
  }))
  const widget = widgetType && apos.area.getWidgetManager(widgetType)
  const describeFields = schema => schema.filter(field => !field.readOnly).map(field => ({
    name: field.name,
    type: field.type,
    label: field.label,
    required: !!field.required,
    ...(field.schema ? { fields: describeFields(field.schema) } : {}),
    ...(Array.isArray(field.choices) ? { choices: field.choices.map(({ label, value }) => ({ label, value })) } : {}),
    ...(field.type === 'relationship' ? { relatedType: field.withType } : {}),
    ...(field.type === 'area' ? { widgetTypes: Object.keys(apos.area.getWidgets(field.options ?? {})) } : {}),
  }))
  return {
    ...contentSummary(apos, req, doc),
    fields: editorialFields(apos, req, doc, schema),
    areas,
    ...(widget ? { widgetSchema: { type: widgetType, fields: describeFields(widgetSchemaFor(widget, req)) } } : {}),
  }
}

function toolError(err) {
  if (err instanceof RequestError) return { code: err.code, message: err.message, ...(err.issues ? { issues: err.issues } : {}) }
  if (err?.data?.parentNotLocalized) return { code: 'parent-not-localized', message: 'Create the parent page translation before localizing this page.' }
  const messages = {
    locked: 'This draft is open for editing. Close it in the Editor before retrying.',
    notfound: 'The document, relationship, or locale could not be found. Search in the intended locale.',
    forbidden: 'The connector account cannot access this document or perform this action.',
    conflict: 'The target already exists or has changed. Search or read the current record before retrying.',
  }
  if (Object.hasOwn(messages, err.name)) return { code: err.name, message: messages[err.name] }
  if (err.name === 'invalid' || Array.isArray(err)) {
    const details = (Array.isArray(err) ? err : err.data?.errors ?? []).slice(0, 12).map(issue => ({ path: issue.path, message: issue.message }))
    return { code: 'invalid-content', message: 'Apostrophe rejected the content. Check the fields and widget types.', issues: details }
  }
  return { code: 'cms-error', message: 'Apostrophe could not complete the operation.' }
}

function jsonResult(value, error = false) {
  return { content: [{ type: 'text', text: JSON.stringify(value) }], ...(error ? { isError: true } : { structuredContent: value }) }
}

export function createEditorialMcp(self, actor) {
  const { apos } = self
  const server = new McpServer({ name: 'ream-editorial', version: '1.0.0' }, {
    instructions: 'Manage existing Ream website content. Match the requested locale. Read the current draft revision before editing. Draft tools never publish. Publishing and page tree actions can change the live site.',
  })
  const base = apos.task.getReq({ user: actor, method: 'POST', aposAi: true, aposExplicitSave: true })
  const locales = apos.i18n.filterPrivateLocales(base, apos.i18n.locales)
  const locale = z.enum(Object.keys(locales)).describe(Object.entries(locales).map(([key, value]) => `${key} is ${value.label || key}.`).join(' '))
  const target = { id: documentId, locale, revision }
  const write = (name, title, description, shape, permission, run, destructiveHint = false) => register(
    name, title, description, z.strictObject(shape), mutationResult, permission, run, { destructiveHint, readOnlyHint: false },
  )
  const read = (name, title, description, shape, output, run) => register(
    name, title, description, z.strictObject(shape), output, 'pages.read', run, { destructiveHint: false, readOnlyHint: true },
  )

  function register(name, title, description, inputSchema, outputSchema, permission, run, annotations) {
    server.registerTool(`ream_${name}`, {
      title,
      description,
      inputSchema,
      outputSchema,
      annotations: { ...annotations, idempotentHint: annotations.readOnlyHint, openWorldHint: true },
    }, async input => {
      try {
        const req = base.clone({ locale: input.locale, mode: input.mode ?? 'draft', data: {}, body: {} })
        if (!may(req, permission) || (req.mode === 'draft' && !apos.permission.can(req, 'view-draft'))) {
          throw new RequestError(403, 'forbidden', 'The connector account lacks permission for this action or draft access.')
        }
        return jsonResult(await run(req, input))
      } catch (error) {
        const result = toolError(error)
        if (result.code === 'cms-error') self.logError('editorial-mcp-operation-failed', { operation: name, errorName: error?.name ?? 'unknown' })
        return jsonResult(result, true)
      }
    })
  }

  read('search_content', 'Search website content', 'Find website pages, pieces, and media by title, text, type, or slug in one locale. Returns document IDs and short summaries.', {
    locale,
    mode,
    query: z.string().trim().min(1).max(200).optional().describe('Search keywords. Omit to list documents.'),
    type: contentType.optional(),
    slug: z.string().max(500).optional().describe('Exact Apostrophe slug.'),
    page: z.number().int().min(1).max(10000).default(1),
    limit: z.number().int().min(1).max(40).default(10),
  }, z.object({ results: z.array(summary), nextPage: z.number().int().nullable() }), async (req, input) => {
    const types = input.type ? [input.type] : contentTypes
    const cursor = apos.doc.find(req, { type: { $in: types }, ...(input.slug ? { slug: input.slug } : {}) })
      .archived(false).areas(false).relationships(false).attachments(false).permission('view')
    if (input.query) cursor.search(input.query)
    const docs = await cursor.sort(input.query ? 'search' : { title: 1, _id: 1 })
      .skip((input.page - 1) * input.limit).limit(input.limit + 1).toArray()
    return { results: docs.slice(0, input.limit).map(doc => contentSummary(apos, req, doc)), nextPage: docs.length > input.limit ? input.page + 1 : null }
  })

  read('get_content', 'Read website content', 'Read one page, piece, or media record including its fields, widgets, relationship IDs and revision. Optionally describe a widget type before inserting it.', {
    locale, mode, id: documentId, widgetType: z.string().min(1).max(120).optional(),
  }, z.object({ document: summary.extend({ fields: widgetFields, areas: z.array(z.object({ field: z.string(), widgetTypes: z.array(z.string()) })), widgetSchema: z.unknown().optional() }) }), async (req, input) => {
    const doc = await apos.doc.find(req, { type: { $in: contentTypes }, $or: [{ aposDocId: input.id }, { _id: input.id }] })
      .archived(false).permission('view').toObject()
    if (!doc) throw new RequestError(404, 'not-found', 'No record matches this ID, locale, and mode. Search for the document first.')
    apos.doc.removeForbiddenFieldsDeep(req, doc)
    return { document: contentView(apos, req, doc, input.widgetType) }
  })

  write('create_piece_draft', 'Create piece draft', 'Create an article, article category, project, or business category draft. Choose the existing piece type and supply its fields. Articles can include body widgets.', {
    locale, piece: pieceCreate,
  }, 'masters.manage', async (req, { piece: { type, fields, widgets } }) => {
    const manager = apos.doc.getManager(type)
    const values = await masterPieceFields(apos, req, pieceKinds[type], fields)
    const body = await widgetPatch(apos, req, { type }, 'body', widgets)
    req.body = { ...values, ...body, slug: apos.util.slugify(fields.title), visibility: 'public' }
    const draft = await manager.restApiRoutes.post(req)
    return { document: contentSummary(apos, req, draft) }
  })

  write('edit_piece_draft', 'Edit piece draft', 'Edit a draft article, article category, project, or business category. Use the type returned by ream_get_content. For articles, fields, category IDs, and body widgets can change in the same save.', {
    ...target, piece: pieceEdit,
  }, 'masters.manage', (req, input) => {
    const { type, widgets, addCategoryIds, removeCategoryIds } = input.piece
    const kind = pieceKinds[type]
    return withDraft(apos, req, input, [type], async current => {
      const manager = apos.doc.getManager(type)
      const fields = { ...input.piece.fields }
      if (addCategoryIds || removeCategoryIds) {
        if (fields.categoryIds) throw new RequestError(400, 'ambiguous-categories', 'Choose a replacement list or category additions and removals.')
        const categoryField = manager.schema.find(field => field.name === '_categories')
        const existing = (current[categoryField.idsStorage] ?? []).map(id => id.split(':')[0])
        const retained = existing.filter(id => !removeCategoryIds?.includes(id))
        fields.categoryIds = [...new Set([...retained, ...(addCategoryIds ?? [])])]
      }
      if (fields.categoryIds?.length === 0) {
        throw new RequestError(400, 'missing-category', 'An article needs at least one article category.')
      }
      const values = await masterPieceFields(apos, req, kind, parse(pieceEditFields[kind], fields), current)
      const body = await widgetPatch(apos, req, current, 'body', widgets)
      const patch = { ...values, ...body }
      if (!Object.keys(patch).length) throw new RequestError(400, 'empty-edit', 'Supply fields or widget changes to save.')
      await manager.applyPatch(req, current, patch, { fetchRelationships: false })
      await manager.update(req, current)
      return { document: contentSummary(apos, req, current), changed: Object.keys(patch) }
    })
  })

  write('archive_piece', 'Archive piece', 'Archive an article, article category, project, or business category by ID and draft revision. Archiving can remove live content.', target,
    'masters.manage', (req, input) => withDraft(apos, req, input, pieceTypes, async draft => {
      const manager = apos.doc.getManager(draft.type)
      await manager.applyPatch(req, draft, { archived: true })
      await manager.update(req, draft)
      return { archivedId: input.id, locale: req.locale }
    }), true)

  write('create_page_draft', 'Create page draft', 'Create a draft page under an existing parent in the same locale. Omit the parent to create a top-level page.', {
    locale, ...c.pageCreate.shape, type: pageType.optional(),
  }, 'pages.manage', async (req, { locale, ...fields }) => ({ document: contentSummary(apos, req, await createPage(apos, req, fields)) }))

  write('edit_page_draft', 'Edit page draft', 'Edit page settings or widgets on one existing draft. Use ream_move_page for tree placement.', {
    ...target,
    fields: z.strictObject({ ...c.pageSettings.partial().shape, hideNavbar: z.boolean().optional(), hideFooter: z.boolean().optional(), navigationGroup: z.boolean().optional() }).optional(),
    widgets: widgetChanges.optional(),
  }, 'pages.manage', (req, input) => withDraft(apos, req, input, pageTypes, async draft => {
    const fields = { ...input.fields }
    if (fields.slug && (isReservedPageSlug(apos, req, fields.slug) || (draft.slug === '/') !== (fields.slug === '/'))) {
      throw new RequestError(400, 'reserved-slug', 'Choose a valid URL for this page.')
    }
    const allowed = apos.doc.getManager(draft.type).allowedSchema(req, draft)
    for (const key of Object.keys(fields)) {
      if (!allowed.some(field => field.name === key && !field.readOnly)) throw new RequestError(400, 'invalid-page-field', `${key} is not editable for this page type.`)
    }
    const patch = { ...fields, ...await widgetPatch(apos, req, draft, 'main', input.widgets) }
    const changed = Object.keys(patch)
    if (!changed.length) throw new RequestError(400, 'empty-edit', 'Supply page settings or widget changes to save.')
    req.body = patch
    const saved = await apos.page.restApiRoutes.patch(req, draft._id, { fetchRelationships: false })
    return { document: contentSummary(apos, req, saved), changed }
  }))

  write('move_page', 'Move page in tree', 'Move a page relative to another page in the same locale. Can change the live URLs of the page and its descendants.', {
    ...target, targetId: documentId.describe('Page to move beside or under.'), position: z.enum(['before', 'after', 'firstChild', 'lastChild']),
  }, 'pages.manage', (req, input) => withDraft(apos, req, input, pageTypes, async draft => {
    requireMovablePage(draft)
    const destination = await findPage(apos, req, input.targetId)
    if (draft._id === destination._id) throw new RequestError(400, 'invalid-target', 'Choose a different page to move relative to.')
    await apos.page.move(req, draft._id, destination._id, input.position)
    const moved = await findPage(apos, req, input.id)
    return { document: contentSummary(apos, req, moved), changed: ['tree position'] }
  }), true)

  write('archive_page', 'Archive page subtree', 'Archive a page and its descendants in the specified locale. Can remove live pages.', target,
    'pages.manage', (req, input) => withDraft(apos, req, input, pageTypes, async draft => {
      requireMovablePage(draft)
      await apos.page.move(req, draft._id, '_archive', 'lastChild')
      return { archivedId: input.id, locale: req.locale }
    }), true)

  write('localize_content', 'Create localized draft', 'Copy one page or piece draft to a new locale. Existing translations are protected from overwrite.', {
    ...target, toLocale: locale,
  }, 'pages.manage', (req, input) => withDraft(apos, req, input, editorialTypes, async draft => {
    if (input.toLocale === req.locale) throw new RequestError(400, 'invalid-locale', 'Choose a different target locale.')
    const destination = req.clone({ locale: input.toLocale })
    const manager = apos.doc.getManager(draft.type)
    await manager.localize(req, draft, input.toLocale, { update: false })
    const found = await manager.find(destination, { aposDocId: input.id }).archived(false).toObject()
    if (!found || typeof found !== 'object' || !found._id) throw new RequestError(409, 'localization-conflict', 'The localized draft could not be created. Check the target locale and parent page.')
    return { document: contentSummary(apos, destination, found) }
  }))

  write('publish_content', 'Publish reviewed draft', 'Publish one exact page or piece draft revision in the specified locale. Updates the live website.', target,
    'pages.publish', (req, input) => withDraft(apos, req, input, editorialTypes, async draft => {
      const manager = apos.doc.getManager(draft.type)
      await manager.publish(req, draft)
      const publishedReq = req.clone({ mode: 'published' })
      const published = await apos.doc.find(publishedReq, { aposDocId: input.id, type: draft.type }).archived(false).toObject()
      if (!published) throw new RequestError(409, 'publication-unconfirmed', 'Read the published version to confirm the outcome.')
      return { document: contentSummary(apos, publishedReq, published), changed: ['publication'] }
    }), true)
  return server
}
