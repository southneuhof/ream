import { createHash, randomUUID } from 'node:crypto'
import * as c from '@carta/contracts'
import { RequestError } from './http.js'

export function revisionFor(doc) {
  return createHash('sha256').update(JSON.stringify([doc._id, doc.updatedAt, doc.slug, doc.path, doc.lastPublishedAt])).digest('hex')
}

export function widgetSchemaFor(manager, req) {
  const schema = manager.allowedSchema?.(req) ?? manager.schema
  return manager.name === '@apostrophecms/rich-text'
    ? [...schema, { name: 'content', type: 'string', label: 'Rich text HTML' }]
    : schema
}

function relationshipValues(value, field) {
  if (field.type === 'relationshipReverse') return (value[field.name] ?? []).map(doc => ({ _id: doc.aposDocId ?? doc._id }))
  const stored = value[field.idsStorage]
  return (stored ?? value[field.name] ?? []).map(item => {
    const id = typeof item === 'string' ? item : item._id
    const properties = value[field.fieldsStorage]?.[id]
    return properties ? { _id: id, _fields: properties } : { _id: id }
  })
}

export function editorialFields(apos, req, document, schema) {
  return Object.fromEntries(schema.flatMap(field => {
    if (field.type === 'relationship' || field.type === 'relationshipReverse') {
      return [[field.name, relationshipValues(document, field)]]
    }
    const value = document[field.name]
    if (value === undefined) return []
    if (field.type === 'array' && Array.isArray(value)) {
      return [[field.name, value.map(item => ({ _id: item._id, ...editorialFields(apos, req, item, field.schema) }))]]
    }
    if (field.type === 'object' && value) {
      return [[field.name, { _id: value._id, ...editorialFields(apos, req, value, field.schema) }]]
    }
    if (field.type === 'area' && value) {
      const items = (value.items ?? []).map(widget => {
        const manager = apos.area.getWidgetManager(widget.type)
        return { _id: widget._id, type: widget.type, ...editorialFields(apos, req, widget, manager ? widgetSchemaFor(manager, req) : []) }
      })
      return [[field.name, { _id: value._id, metaType: 'area', items }]]
    }
    return [[field.name, value]]
  }))
}

async function resolveRelationship(apos, req, field, ids) {
  if (!Array.isArray(ids) || ids.some(id => !c.id.safeParse(id).success)) {
    throw new RequestError(400, 'invalid-relationship', `${field.name} needs an array of document IDs.`)
  }
  if (field.max && ids.length > field.max) {
    throw new RequestError(400, 'invalid-relationship', `${field.name} accepts at most ${field.max} related records.`)
  }
  if (!ids.length) return []
  const manager = apos.doc.getManager(field.withType)
  const docs = await manager.find(req, { $or: [{ aposDocId: { $in: ids } }, { _id: { $in: ids } }] })
    .archived(false).permission('view').areas(false).relationships(false).attachments(false).toArray()
  const nativeIds = new Map(docs.map(doc => [doc.aposDocId ?? doc._id, doc._id]))
  const nativeIdSet = new Set(nativeIds.values())
  return ids.map(id => {
    const _id = nativeIds.get(id) ?? (nativeIdSet.has(id) ? id : null)
    if (!_id) throw new RequestError(400, 'invalid-relationship', `Choose an active ${field.withType} record in the selected locale for ${field.name}.`)
    return { _id }
  })
}

async function validateFields(apos, req, schema, fields, allowId = false) {
  for (const [key, value] of Object.entries(fields)) {
    if (allowId && key === '_id' && c.id.safeParse(value).success) continue
    if (['__proto__', 'constructor', 'prototype'].includes(key)) throw new RequestError(400, 'invalid-widget-field', 'Use a field advertised by the widget schema.')
    const field = schema.find(field => field.name === key && !field.readOnly && field.type !== 'relationshipReverse')
    if (!field || field.type === 'area') {
      throw new RequestError(400, 'invalid-widget-field', `${key} is not an editable widget field. Use widget changes to edit nested areas.`)
    }
    if (field.type === 'array' && Array.isArray(value)) {
      for (const item of value) if (item && typeof item === 'object') await validateFields(apos, req, field.schema, item, true)
    } else if (field.type === 'object' && value && typeof value === 'object') {
      await validateFields(apos, req, field.schema, value, true)
    } else if (field.type === 'relationship') {
      fields[key] = await resolveRelationship(apos, req, field, value)
    }
  }
}

function areasIn(apos, req, object, schema) {
  return schema.flatMap(field => {
    const value = object[field.name]
    if (!value || field.readOnly) return []
    if (field.type === 'area') {
      return [{ area: value, field }, ...value.items.flatMap(widget => {
        const manager = apos.area.getWidgetManager(widget.type)
        return manager ? areasIn(apos, req, widget, widgetSchemaFor(manager, req)) : []
      })]
    }
    if (field.type === 'array') return value.flatMap(item => areasIn(apos, req, item, field.schema))
    if (field.type === 'object') return areasIn(apos, req, value, field.schema)
    return []
  })
}

export async function widgetPatch(apos, req, doc, name, changes) {
  if (!changes?.length) return {}
  const manager = apos.doc.getManager(doc.type)
  const schema = manager.allowedSchema(req, doc).filter(field => field.name === name && field.type === 'area' && !field.readOnly)
  if (!schema.length) throw new RequestError(400, 'missing-area', 'This page type does not have an editable content area.')
  const data = editorialFields(apos, req, doc, schema)
  data[name] ??= { _id: apos.util.generateId(), metaType: 'area', items: [] }
  for (const change of changes) {
    const target = change.areaId
      ? areasIn(apos, req, data, schema).find(({ area }) => area._id === change.areaId)
      : { area: data[name], field: schema[0] }
    if (!target) throw new RequestError(400, 'missing-area', 'Read the draft again to get the current area IDs.')
    const { items } = target.area
    const index = change.action === 'insert' ? -1 : items.findIndex(item => item._id === change.widgetId)
    if (change.action !== 'insert' && index === -1) throw new RequestError(400, 'missing-widget', 'Read the draft again to get the current widget IDs.')
    if (change.action === 'remove') {
      items.splice(index, 1)
      continue
    }
    if (change.action === 'edit') {
      const manager = apos.area.getWidgetManager(items[index].type)
      if (!manager) throw new RequestError(400, 'unknown-widget', 'This widget type is unavailable.')
      await validateFields(apos, req, widgetSchemaFor(manager, req), change.fields)
      Object.assign(items[index], change.fields)
      continue
    }
    if (change.action === 'move' && change.beforeId === change.widgetId) continue
    let widget
    if (change.action === 'insert') {
      const allowed = apos.area.getWidgets(target.field.options ?? {})
      const manager = apos.area.getWidgetManager(change.type)
      if (!manager || !Object.hasOwn(allowed, change.type)) throw new RequestError(400, 'unknown-widget', 'Use a widget type allowed in this area.')
      await validateFields(apos, req, widgetSchemaFor(manager, req), change.fields)
      widget = { _id: apos.util.generateId(), type: change.type, ...change.fields }
    } else {
      widget = items.splice(index, 1)[0]
    }
    const before = change.beforeId === undefined ? items.length : items.findIndex(item => item._id === change.beforeId)
    if (before === -1) throw new RequestError(400, 'missing-widget', 'The placement target must be a widget in the same area.')
    items.splice(before, 0, widget)
  }
  return { [name]: data[name] }
}

export async function withDraft(apos, req, target, types, run) {
  const find = () => apos.doc.find(req, { aposDocId: target.id, type: { $in: types } }).archived(false).permission('edit').toObject()
  const draft = await find()
  if (!draft) throw new RequestError(404, 'not-found', 'No editable draft matches that ID and locale. Search in draft mode.')
  const tabId = randomUUID()
  await apos.doc.lock(req, draft, tabId, { force: false })
  try {
    const locked = async () => {
      const current = await find()
      if (!current || revisionFor(current) !== target.revision) {
        throw new RequestError(409, 'stale-revision', 'This draft changed. Read it again before trying the edit.')
      }
      return run(current)
    }
    return apos.page.isPage(draft)
      ? await apos.page.withLock(req, locked)
      : await apos.lock.withLock(`@apostrophecms/${draft._id}`, locked)
  } finally {
    await apos.doc.unlock(req, draft, tabId)
  }
}
