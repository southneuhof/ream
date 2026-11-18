export interface SiteLocale {
  name: string
  languageTag: string
  label: string
  homePageUrl: string
}

export interface PublicLocale extends SiteLocale {
  href: string
}

export interface HkrNavigation {
  destinations: Record<string, string>
  home?: string
}

export interface LanguageLink extends PublicLocale {
  current: boolean
  canonical: string
}

export function languageLinks(locales: PublicLocale[], current: string | undefined, request: URL, site: URL | undefined): LanguageLink[] {
  const search = new URLSearchParams(request.searchParams)
  for (const name of ['aposLocale', 'aposMode', 'aposRefresh', 'cartaEdit', 'aposEdit', 'aposShareId', 'aposShareKey']) search.delete(name)
  return locales.map(locale => {
    const destination = new URL(locale.href, site ?? request)
    const canonical = destination.href
    destination.search = search.toString()
    return { ...locale, href: destination.href, canonical, current: locale.name === current }
  })
}
