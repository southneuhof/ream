import * as c from '@carta/contracts'
import { z } from 'zod'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues: z.output<typeof c.problem>['issues'] = [],
    readonly postWrite = false,
  ) {
    super(message)
  }
}

const cmsError = z.object({
  name: z.string(),
  message: z.string().optional(),
  data: z.object({
    errors: z.array(z.object({ path: z.string().optional(), message: z.string() })).optional(),
  }).optional(),
})

type RequestOptions = { method?: string; body?: unknown; query?: Record<string, string | number | undefined>; signal?: AbortSignal }

export function createClient({ base = '/api/v1', fetcher = globalThis.fetch } = {}) {
  async function request<T extends z.ZodType>(path: string, schema: T, options: RequestOptions = {}): Promise<z.output<T>> {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined) query.set(key, String(value))
    }
    const response = await fetcher(base + path + (query.size ? '?' + query : ''), {
      method: options.method,
      credentials: 'same-origin',
      signal: options.signal,
      headers: {
        accept: 'application/json',
        ...(options.body === undefined || options.body instanceof FormData ? {} : { 'content-type': 'application/json' }),
      },
      body: options.body === undefined || options.body instanceof FormData ? options.body : JSON.stringify(options.body),
    })
    const raw: unknown = await response.json().catch(() => null)
    if (!response.ok) {
      const parsed = c.problem.safeParse(raw)
      if (parsed.success) throw new ApiError(response.status, parsed.data.error, parsed.data.message, parsed.data.issues)
      const native = cmsError.safeParse(raw)
      const fallback = `Request failed (${response.status}).`
      if (native.success) {
        const issues = native.data.data?.errors?.map(issue => ({ path: issue.path?.split('.') ?? [], message: issue.message }))
        throw new ApiError(response.status, native.data.name, native.data.message || fallback, issues)
      }
      throw new ApiError(response.status, 'request-failed', fallback)
    }
    const parsed = schema.safeParse(raw)
    if (!parsed.success) {
      const postWrite = options.method !== undefined && options.method !== 'GET'
      throw new ApiError(response.status, 'invalid-response', 'The server returned an unexpected response.', [], postWrite)
    }
    return parsed.data
  }

  function write<I extends z.ZodType, O extends z.ZodType>(method: string, path: string, input: I, output: O, body: z.input<I>, query?: RequestOptions['query']) {
    return request(path, output, { method, body: input.parse(body), query })
  }

  function list<T extends z.ZodType>(path: string, row: T, query: z.input<typeof c.collectionQuery>, signal?: AbortSignal) {
    return request(path, c.collection(row), { query: c.collectionQuery.parse(query), signal })
  }

  function recordPath(path: string, id: string) {
    return path + '/' + encodeURIComponent(c.id.parse(id))
  }

  const pages = '/carta/pages'
  const accounts = '/carta/accounts'
  const masterPath = (kind: c.MasterKind) => '/carta/masters/' + c.masterKinds.parse(kind)

  return {
    session: () => request('/carta/session', c.session),
    analytics: {
      search: (query: c.SearchReportQuery = {}, signal?: AbortSignal) =>
        request('/carta-analytics/search', c.searchReport, { query: c.searchReportQuery.parse(query), signal }),
      acquisition: (query: c.AcquisitionReportQuery = {}, signal?: AbortSignal) =>
        request('/carta-analytics/acquisition', c.acquisitionReport, { query: c.acquisitionReportQuery.parse(query), signal }),
    },
    wispSession: (signal?: AbortSignal) => request('/carta/wisp-session', c.wispSession, { method: 'POST', signal }),
    login: (input: z.input<typeof c.loginInput>) => write('POST', '/carta/login', c.loginInput, c.session, input),
    logout: () => request('/carta/logout', c.session, { method: 'POST' }),
    roles: (query: z.input<typeof c.roleQuery> = {}, signal?: AbortSignal) =>
      request('/carta/roles', c.collection(c.role), { query: c.roleQuery.parse(query), signal }),
    accounts: {
      list: (query: z.input<typeof c.collectionQuery>, signal?: AbortSignal) => list(accounts, c.account, query, signal),
      detail: (id: string, signal?: AbortSignal) => request(recordPath(accounts, id), c.account, { signal }),
      create: (input: z.input<typeof c.accountInput>) => write('POST', accounts, c.accountInput, c.account, input),
      update: (id: string, input: z.input<typeof c.accountUpdate>) => write('PUT', recordPath(accounts, id), c.accountUpdate, c.account, input),
    },
    locales: (signal?: AbortSignal) => request('/carta/locales', c.contentLocales, { signal }),
    pages: {
      list: (query: z.input<typeof c.contentListQuery>, signal?: AbortSignal) =>
        request(pages, c.collection(c.page), { query: c.contentListQuery.parse(query), signal }),
      tree: (query: z.input<typeof c.pageTreeQuery> = {}, signal?: AbortSignal) =>
        request(pages + '/tree', c.pageTree, { query: c.pageTreeQuery.parse(query), signal }),
      detail: (id: string, signal?: AbortSignal, query: c.ContentLocaleQuery = {}) =>
        request(recordPath(pages, id), c.page, { query: c.contentLocaleQuery.parse(query), signal }),
      create: (input: z.input<typeof c.pageCreate>, query: c.ContentLocaleQuery = {}) =>
        write('POST', pages, c.pageCreate, c.page, input, c.contentLocaleQuery.parse(query)),
      update: (id: string, input: z.input<typeof c.pageSettings>, query: c.ContentLocaleQuery = {}) =>
        write('PUT', recordPath(pages, id), c.pageSettings, c.page, input, c.contentLocaleQuery.parse(query)),
      delete: (id: string, query: c.ContentLocaleQuery = {}) =>
        request(recordPath(pages, id), c.deletion, { method: 'DELETE', query: c.contentLocaleQuery.parse(query) }),
    },
    assets: {
      read: (id: string) => request(recordPath('/carta/assets', id), c.attachment),
      upload: (file: File, signal?: AbortSignal) => {
        const body = new FormData()
        body.append('file', file)
        return request('/@apostrophecms/attachment/upload', c.attachment, { method: 'POST', body, signal })
      },
    },
    masters: {
      families: (kind: c.MasterKind, query: z.input<typeof c.collectionQuery>, signal?: AbortSignal) =>
        request('/carta/master-families/' + c.masterKinds.parse(kind), c.collection(c.masterFamily), { query: c.collectionQuery.parse(query), signal }),
      list: (kind: c.MasterKind, query: z.input<typeof c.contentListQuery>, signal?: AbortSignal) =>
        request(masterPath(kind), c.collection(c.master), { query: c.contentListQuery.parse(query), signal }),
      detail: (kind: c.MasterKind, id: string, signal?: AbortSignal, query: c.ContentLocaleQuery = {}) =>
        request(recordPath(masterPath(kind), id), c.master, { query: c.contentLocaleQuery.parse(query), signal }),
      create: (kind: c.MasterKind, input: z.input<typeof c.masterFields>, query: c.ContentLocaleQuery = {}) =>
        write('POST', masterPath(kind), c.masterInputs[kind], c.master, input, c.contentLocaleQuery.parse(query)),
      update: (kind: c.MasterKind, id: string, input: z.input<typeof c.masterFields>, query: c.ContentLocaleQuery = {}) =>
        write('PUT', recordPath(masterPath(kind), id), c.masterInputs[kind], c.master, input, c.contentLocaleQuery.parse(query)),
      localize: (kind: c.MasterKind, id: string, input: z.input<typeof c.masterLocalization>, query: c.ContentLocaleQuery) =>
        write('POST', recordPath(masterPath(kind), id) + '/localize', c.masterLocalization, c.master, input, c.contentLocaleQuery.parse(query)),
      delete: (kind: c.MasterKind, id: string, query: c.ContentLocaleQuery = {}) =>
        request(recordPath(masterPath(kind), id), c.deletion, { method: 'DELETE', query: c.contentLocaleQuery.parse(query) }),
    },
  }
}
