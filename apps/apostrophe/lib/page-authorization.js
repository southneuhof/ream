import { may } from './policy.js'

const patchOperators = new Set(['$push', '$pullAll', '$pullAllById', '$move'])
const pageContentPath = /^(?:main|@[A-Za-z0-9_-]+)(?:\.|$)/

function record(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
}

function contentPatch(input, contentPath) {
  return record(input) && Object.entries(input).every(([key, value]) =>
    key === '_advisoryLock' || contentPath.test(key) ||
    (patchOperators.has(key) && record(value) && Object.keys(value).every(path => contentPath.test(path))))
}

export function editsOnlyContent(req) {
  return !!req.user?.cartaRole && !may(req, 'pages.manage')
}

export function authorizeContentPatch(apos, req, contentPath) {
  const { body } = req
  const allowed = record(body) && Object.hasOwn(body, '_patches')
    ? Array.isArray(body._patches) && body._patches.every(patch => contentPatch(patch, contentPath)) &&
      Object.keys(body).every(key => key === '_patches' || key === '_advisoryLock')
    : contentPatch(body, contentPath)
  if (!allowed || req.aposRestoreVersion) throw apos.error('forbidden', 'You can only edit the content.')
}

export function authorizePagePatch(apos, req) {
  if (editsOnlyContent(req)) authorizeContentPatch(apos, req, pageContentPath)
}

export function authorizePageManagement(apos, req) {
  if (editsOnlyContent(req)) throw apos.error('forbidden', 'You do not have permission to manage pages.')
}
