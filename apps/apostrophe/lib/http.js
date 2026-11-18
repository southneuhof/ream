import { collectionQuery, contentLocaleQuery, problem } from '@carta/contracts'
import { may } from './policy.js'

export class RequestError extends Error {
  constructor(status, code, message, issues) {
    super(message)
    this.status = status
    this.code = code
    this.issues = issues
  }
}

export function parse(schema, input) {
  const result = schema.safeParse(input)
  if (result.success) return result.data
  throw new RequestError(400, 'invalid-input', 'Check the highlighted fields.', result.error.issues.map(issue => ({
    path: issue.path.map(part => typeof part === 'number' ? part : String(part)),
    message: issue.message,
  })))
}

export function endpoint(schema, permission, run) {
  return async (req, res, next) => {
    req.res.setHeader('Cache-Control', 'private, no-store')
    try {
      if (permission && !req.user) throw new RequestError(401, 'unauthenticated', 'Sign in to continue.')
      if (permission && !may(req, permission)) throw new RequestError(403, 'forbidden', 'You do not have access to this action.')
      res.json(schema.parse(await run(req)))
    } catch (error) {
      if (!(error instanceof RequestError)) return next(error)
      req.res.status(error.status).json(problem.parse({ error: error.code, message: error.message, issues: error.issues }))
    }
  }
}

export function routeId(req, schema) {
  return parse(schema, req.params.id)
}

export function queryFor(req) {
  return parse(collectionQuery, req.query)
}

export function contentQueryFor(req, schema = contentLocaleQuery) {
  const query = parse(schema, req.query)
  if (query.aposLocale !== undefined && query.aposLocale !== req.locale) {
    throw new RequestError(400, 'invalid-locale', 'Choose a configured content language.')
  }
  return query
}

export function resultPage(data, total, { page, limit }) {
  return { data, meta: { total, totalPage: Math.ceil(total / limit), page, pageSize: limit } }
}

export function notFound() {
  return new RequestError(404, 'not-found', 'The record was not found.')
}

export function escapeSearch(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
