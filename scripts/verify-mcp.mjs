import assert from 'node:assert/strict'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'

export async function verifyMcp({ origin, token, api, account, withHkr }) {
  const endpoint = new URL('/api/v1/carta/mcp', origin.cms)
  const headers = token ? { Authorization: `Bearer ${token}` } : {}
  if (token) assert.equal((await fetch(endpoint)).status, 401)
  assert.equal((await fetch(new URL('/.well-known/oauth-protected-resource' + endpoint.pathname, endpoint))).status, 404)
  assert.equal((await fetch(endpoint, { headers: { ...headers, Origin: 'https://unrelated.example' } })).status, 403)
  const legacy = await fetch(endpoint, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-11-25' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  })
  assert.equal(legacy.status, 200)
  const legacyBody = await legacy.text()
  assert(legacyBody.includes('ream_edit_piece_draft'))
  const client = new Client({ name: 'ream-verifier', version: '1.0.0' })
  await client.connect(new StreamableHTTPClientTransport(endpoint, { requestInit: { headers } }))
  try {
    const tools = (await client.listTools()).tools
    assert.equal(tools.length, 11)
    const pieceTools = tools.filter(tool => tool.name.includes('_piece'))
    assert.deepEqual(pieceTools.map(tool => tool.name).sort(), ['ream_archive_piece', 'ream_create_piece_draft', 'ream_edit_piece_draft'])
    for (const tool of pieceTools.filter(tool => tool.name !== 'ream_archive_piece')) {
      const piece = tool.inputSchema.properties.piece
      assert.deepEqual((piece.oneOf ?? piece.anyOf).map(branch => branch.properties.type.const).sort(), [
        'hkr-article', 'hkr-article-category', 'hkr-project', 'hkr-project-category',
      ])
    }
    assert.deepEqual(tools.filter(tool => tool.annotations.readOnlyHint).map(tool => tool.name).sort(), ['ream_get_content', 'ream_search_content'])
    assert.equal(tools.find(tool => tool.name === 'ream_publish_content').annotations.destructiveHint, true)
    const called = new Set()
    async function call(name, args, errorCode) {
      const result = await client.callTool({ name: `ream_${name}`, arguments: args })
      called.add(`ream_${name}`)
      if (errorCode) {
        assert.equal(result.isError, true, name)
        assert.equal(JSON.parse(result.content[0].text).code, errorCode, name)
        return
      }
      assert(!result.isError, `${name}: ${result.content[0]?.text}`)
      assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent)
      return result.structuredContent
    }
    async function document(id, mode = 'draft', locale = 'en', extras = {}) {
      return (await call('get_content', { id, mode, locale, ...extras })).document
    }
    const target = doc => ({ id: doc.id, locale: doc.locale, revision: doc.revision })
    const publish = async doc => (await call('publish_content', target(doc))).document
    const createPiece = async (type, fields, options) => (await call('create_piece_draft', { locale: 'en', piece: { type, fields, ...options } })).document
    const editPiece = (doc, changes, errorCode) => call('edit_piece_draft', { ...target(doc), piece: { type: doc.type, ...changes } }, errorCode)

    const media = await call('search_content', { locale: 'en', type: '@apostrophecms/image', query: 'Media verification image' })
    const image = await document(media.results.find(result => result.title === 'Media verification image').id, 'published')
    assert(image.fields.attachment._id)
    const attachment = await api('/carta/assets/' + image.fields.attachment._id)
    const originalMedia = new URL(attachment._urls.original, origin.site)
    assert.equal(originalMedia.origin, origin.site)
    assert.match(originalMedia.pathname, /^\/uploads\/attachments\//)
    const bytes = await fetch(originalMedia)
    assert.equal(bytes.status, 200)
    assert.equal(bytes.headers.get('content-type'), 'image/png')
    assert.equal(Buffer.from(await bytes.arrayBuffer()).subarray(1, 4).toString(), 'PNG')

    if (withHkr) {
      const { results } = await call('search_content', { locale: 'en', type: 'hkr-article', query: 'Cemara' })
      const summary = results.find(item => item.title === 'Promo Cluster Cemara Tahap 1 - H City Sawangan')
      assert(summary, 'The seeded Cemara article should appear in the first search page.')
      const promotion = await document(summary.id, 'published')
      assert.equal(promotion.path, '/article/promo-cluster-cemara-tahap-1-h-city-sawangan')
      assert.equal(promotion.fields._categories.length, 3)
      assert(promotion.fields.body.items.some(widget => widget.content?.includes('Cluster Cemara hadir')))
      const page = await call('search_content', { locale: 'en', slug: '/bisnis-kami/perumahan/h-city-sawangan' })
      const sawangan = await document(page.results[0].id, 'published')
      const unitShowcase = sawangan.fields.main.items.find(widget => widget.type === 'product-showcase')
      assert(unitShowcase.groups.some(cluster => cluster.tabs.length > 0))
    }

    const first = await createPiece('hkr-article-category', { title: 'MCP Sustainability' })
    const second = await createPiece('hkr-article-category', { title: 'MCP Projects' })
    await editPiece(first, { type: 'hkr-project', fields: { title: 'Wrong piece type' } }, 'not-found')
    const category = (await editPiece(first, { fields: { description: 'Environmental reporting' } })).document
    assert.equal(category.mode, 'draft')
    await call('get_content', { locale: 'en', id: category.id }, 'not-found')
    const localized = (await call('localize_content', { ...target(category), toLocale: 'en-US' })).document
    assert.equal(localized.id, first.id)
    assert.equal(localized.locale, 'en-US')
    await call('localize_content', { ...target(category), toLocale: 'en-US' }, 'conflict')
    assert.equal((await publish(category)).mode, 'published')
    await publish(second)

    const business = await createPiece('hkr-project-category', { title: 'MCP Commercial', code: 'mcp-commercial' })
    const editedBusiness = (await editPiece(business, { fields: { title: 'MCP Commercial Development' } })).document
    await call('create_piece_draft', { locale: 'en', piece: { type: 'hkr-project-category', fields: { title: 'MCP Duplicate', code: 'mcp-commercial' } } }, 'duplicate-code')
    await publish(editedBusiness)
    const project = await createPiece('hkr-project', { title: 'MCP Project', categoryId: business.id })
    const editedProject = (await editPiece(project, { fields: { location: 'Jakarta' } })).document
    const projectContents = await document(project.id)
    assert(projectContents.fields._category[0]._id.startsWith(business.id))
    assert.equal(projectContents.fields.location, 'Jakarta')
    await publish(editedProject)

    const article = await createPiece('hkr-article', {
      title: 'MCP editorial article', publishedOn: '2026-01-01', categoryIds: [first.id],
    }, {
      widgets: [{ action: 'insert', type: '@apostrophecms/rich-text', fields: { content: '<p>Original article introduction.</p>' } }],
    })
    const original = await document(article.id)
    const widget = original.fields.body.items[0]
    assert.equal(widget.content, '<p>Original article introduction.</p>')
    await editPiece(original, {
      addCategoryIds: [second.id],
      widgets: [
        { action: 'edit', widgetId: widget._id, fields: { content: '<p>Updated article introduction.</p>' } },
        { action: 'insert', type: '@apostrophecms/image', fields: { _image: [image.id] } },
      ],
    })
    const editedArticle = await document(article.id)
    assert.deepEqual(editedArticle.fields._categories.map(category => category._id.split(':')[0]), [first.id, second.id])
    assert.equal(editedArticle.fields.body.items[0]._id, widget._id)
    assert.equal(editedArticle.fields.body.items[0].content, '<p>Updated article introduction.</p>')
    assert(editedArticle.fields.body.items[1]._image[0]._id.startsWith(image.id))
    await editPiece(editedArticle, {
      widgets: [{ action: 'edit', widgetId: editedArticle.fields.body.items[1]._id, fields: { _image: ['missing-media-id'] } }],
    }, 'invalid-relationship')
    const edit = (await editPiece(editedArticle, {
      widgets: [{ action: 'edit', widgetId: widget._id, fields: { content: '<p>Reviewed article introduction.</p>' } }],
    })).document
    assert.equal((await document(article.id)).fields.body.items[1]._image[0]._id, image.id)
    await editPiece(original, { fields: { excerpt: 'Stale overwrite' } }, 'stale-revision')
    await call('get_content', { locale: 'en', id: article.id }, 'not-found')
    const publishedArticle = await publish(edit)
    assert.equal(publishedArticle.mode, 'published')
    const history = await api(`/@apostrophecms/document-versions?docId=${article.id}:en:draft`)
    assert(history.results.some(version => version.ai && version.authorId === account.id))

    const parent = (await call('create_page_draft', { locale: 'en', title: 'MCP First Parent' })).document
    const destination = (await call('create_page_draft', { locale: 'en', title: 'MCP Destination' })).document
    const child = (await call('create_page_draft', { locale: 'en', title: 'MCP Child', parentId: parent.id })).document
    const changedChild = (await call('edit_page_draft', {
      ...target(child), fields: { seoDescription: 'Written through the editorial connector' },
      widgets: [{ action: 'insert', type: 'text-block', fields: { heading: 'Editorial verification', body: 'MCP content' } }],
    })).document
    const childDocument = await document(child.id, 'draft', 'en', { widgetType: 'text-block' })
    assert.equal(childDocument.fields.main.items[0].heading, 'Editorial verification')
    assert(childDocument.widgetSchema.fields.some(field => field.name === 'heading'))
    assert(childDocument.editorUrl.startsWith(`${origin.site}/admin/editor?path=`))
    const nativeDraft = `/@apostrophecms/page/${child.id}?aposMode=draft`
    await api(nativeDraft, { method: 'PATCH', data: { _advisoryLock: { tabId: 'mcp-verifier-editor', lock: true } } })
    try {
      await call('edit_page_draft', { ...target(childDocument), fields: { title: 'Blocked edit' } }, 'locked')
    } finally {
      await api(nativeDraft, { method: 'PATCH', data: { _advisoryLock: { tabId: 'mcp-verifier-editor', lock: false } } })
    }
    assert.equal((await fetch(origin.site + childDocument.path)).status, 404)
    await publish(parent)
    await publish(destination)
    const liveChild = await publish(changedChild)
    const page = await fetch(origin.site + liveChild.path)
    assert.equal(page.status, 200)
    assert((await page.text()).includes('Editorial verification'))
    const moved = (await call('move_page', { ...target(await document(child.id)), targetId: destination.id, position: 'lastChild' })).document
    assert.equal(moved.parentId, destination.id)
    assert.equal(moved.path, `${destination.path}/mcp-child`)
    const results = await call('search_content', { locale: 'en', mode: 'draft', type: 'standard-page', query: 'MCP Child' })
    assert(results.results.some(result => result.id === child.id))

    await call('archive_page', target(await document(destination.id)))
    await call('get_content', { locale: 'en', mode: 'draft', id: child.id }, 'not-found')
    assert.equal((await fetch(origin.site + moved.path)).status, 404)
    await call('archive_piece', target(await document(parent.id)), 'not-found')
    for (const piece of [article, first, project, business]) {
      await call('archive_piece', target(await document(piece.id)))
      await call('get_content', { locale: 'en', id: piece.id }, 'not-found')
    }
    assert.deepEqual([...called].sort(), tools.map(tool => tool.name).sort())

    await api(`/carta/accounts/${account.id}`, { method: 'PUT', data: { title: 'Editorial MCP', role: 'viewer', active: true } })
    await call('create_piece_draft', { locale: 'en', piece: { type: 'hkr-article-category', fields: { title: 'Denied' } } }, 'forbidden')
    await call('search_content', { locale: 'en', mode: 'draft' }, 'forbidden')
    await call('search_content', { locale: 'en', mode: 'published', limit: 1 })
    await api(`/carta/accounts/${account.id}`, { method: 'PUT', data: { title: 'Editorial MCP', role: 'viewer', active: false } })
    assert.equal((await fetch(endpoint, { headers })).status, 403)
    console.log(`Verified all 11 editorial MCP tools ${token ? 'with a bearer token' : 'without caller credentials'}, including shared create, edit, and archive across all four piece types.`)
  } finally {
    await client.close()
  }
}
