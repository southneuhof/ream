declare module '@apostrophecms/apostrophe-astro/helpers/universal' {
  export * from '@apostrophecms/apostrophe-astro/types/helpers/universal/index.js'
}

declare module '@apostrophecms/apostrophe-astro/lib/aposPageFetch.js' {
  type PageData = {
    locale?: string
    cartaLocale?: import('./locale').SiteLocale
    cartaPublicLocales?: import('./locale').PublicLocale[]
    hkrNavigation?: import('./locale').HkrNavigation
    visitorLabels?: { language: string; notFound: string; unavailable: string; home: string }
    home?: { _url?: string }
    page?: {
      type: string
      title: string
      slug: string
      seoDescription?: string
      _edit?: boolean
      aposDocId: string
      aposMode: 'draft' | 'published'
      hideNavbar?: boolean
      hideFooter?: boolean
      navigationGroup?: boolean
      sourcePath?: string
    }
    piece?: {
      title: string
      slug: string
      excerpt?: string
      _edit?: boolean
      aposDocId: string
      aposMode: 'draft' | 'published'
    }
    user?: { _id: string }
    notFound?: boolean
    errorFetchingPage?: unknown
  }
  type Redirect = { redirect: true; url: string; status: 301 | 302 | 303 | 307 | 308; page?: never; piece?: never; user?: never; notFound?: never; errorFetchingPage?: never }
  export default function aposPageFetch(request: Request): Promise<(PageData & { redirect?: false }) | Redirect>
}
