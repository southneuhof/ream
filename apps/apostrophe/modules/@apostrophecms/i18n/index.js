export default {
  options: {
    // Indonesian content already uses the original Apostrophe locale key.
    defaultLocale: 'en',
    locales: {
      en: { label: 'Bahasa Indonesia', intlMapping: 'id' },
      'en-US': { label: 'English', intlMapping: 'en', prefix: '/en' },
    },
  },
  extendHandlers(self) {
    return {
      '@apostrophecms/page:beforeSend': {
        async addLocalizations(superAdd, req) {
          await superAdd(req)
          const describe = (name, homePageUrl) => {
            const { label = name, intlMapping = name } = self.locales[name]
            return { name, label, languageTag: intlMapping, homePageUrl }
          }
          req.data.cartaLocale = describe(req.locale, `${req.prefix}/`)

          const context = req.data.piece || req.data.page
          if (req.mode !== 'published' || context?.aposMode !== 'published' ||
            context.visibility !== 'public' || context.navigationGroup) return
          const manager = self.apos.doc.getManager(context.type)
          const publicLocales = self.filterPrivateLocales({}, self.locales)
          if (!Object.hasOwn(publicLocales, req.locale)) return
          const candidates = req.data.localizations?.filter(version =>
            version.available && version.visibility === 'public' && Object.hasOwn(publicLocales, version.locale)) ?? []

          const variants = await Promise.all(candidates.map(async version => {
            let doc = context
            if (req.user || !version.current || !context._url) {
              // Each piece must resolve against its own locale's public index page.
              const localeReq = req.clone({ locale: version.locale, user: null, query: {}, data: {}, aposParentPageCache: {} })
              doc = await manager.find(localeReq, { aposDocId: context.aposDocId })
                .archived(false).areas(false).relationships(false).attachments(false).toObject()
            }
            if (!doc?._url || doc.navigationGroup) return null
            return { ...describe(version.locale, version.homePageUrl), href: doc._url }
          }))
          req.data.cartaPublicLocales = variants.filter(Boolean)
        },
      },
    }
  },
}
