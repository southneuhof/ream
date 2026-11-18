export interface Category {
  title: string
  slug: string
}

export interface ArticleSummary {
  title: string
  slug: string
  publishedOn: string
  excerpt?: string
  thumbnail?: string
  _url?: string
  externalUrl?: string
  _categories: Category[]
}

export interface ArticleSection {
  title?: string
  subtitle?: string
  description?: string
  link?: string
  linkLabel?: string
  mainCategories?: Category[]
  filterCategories?: Category[]
  anyCategories?: Category[]
  allCategories?: Category[]
}

const modules = {
  article: 'hkr-article',
  category: 'hkr-article-category',
} as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isCategory(value: unknown): value is Category {
  return isRecord(value) && typeof value.title === 'string' && typeof value.slug === 'string'
}

function toArticleSummary(value: unknown): ArticleSummary | undefined {
  if (!isRecord(value) || typeof value.title !== 'string' || typeof value.slug !== 'string' ||
    typeof value.publishedOn !== 'string') return undefined
  return {
    title: value.title,
    slug: value.slug,
    publishedOn: value.publishedOn,
    excerpt: typeof value.excerpt === 'string' ? value.excerpt : undefined,
    thumbnail: typeof value.thumbnail === 'string' ? value.thumbnail : undefined,
    _url: typeof value._url === 'string' ? value._url : undefined,
    externalUrl: typeof value.externalUrl === 'string' ? value.externalUrl : undefined,
    _categories: Array.isArray(value._categories) ? value._categories.filter(isCategory) : [],
  }
}

async function publicPieces(type: keyof typeof modules, locale: string): Promise<unknown[]> {
  const url = new URL('/api/v1/' + modules[type], process.env.CARTA_CMS_ORIGIN || 'http://localhost:3000')
  url.searchParams.set('aposLocale', locale)
  url.searchParams.set('perPage', '100')
  const entries: unknown[] = []
  let page = 1
  let pages = 1
  do {
    url.searchParams.set('page', String(page))
    const response = await fetch(url, { signal: AbortSignal.timeout(4000) })
    if (!response.ok) throw new Error(`Unable to read published ${type} records. HTTP ${response.status}.`)
    const result: unknown = await response.json()
    if (!isRecord(result) || !Array.isArray(result.results)) {
      throw new Error(`Apostrophe returned invalid published ${type} data.`)
    }
    entries.push(...result.results)
    pages = typeof result.pages === 'number' ? result.pages : 1
    page++
  } while (page <= pages)
  return entries
}

export async function publishedCategories(locale: string) {
  return (await publicPieces('category', locale)).filter(isCategory)
}

export async function publishedArticles(locale: string) {
  return (await publicPieces('article', locale)).flatMap(value => {
    const article = toArticleSummary(value)
    return article ? [article] : []
  })
}

export function formatDate(date: string, languageTag: string) {
  return new Intl.DateTimeFormat(languageTag, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(date))
}
