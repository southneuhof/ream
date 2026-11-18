import { authorizePageManagement, authorizePagePatch, editsOnlyContent } from '../../../lib/page-authorization.js'

const managementMethods = [
  'move', 'share', 'unshare', 'revertDraftToPublished', 'getBatchArchivePatches', 'getBatchRestorePatches',
]

export default {
  options: {
    quickCreate: false,
    types: [
      { name: 'standard-page', label: 'Standard page' },
      { name: 'hkr-page', label: 'HK Realtindo page' },
      { name: 'hkr-article-page', label: 'Articles index' },
      { name: '@apostrophecms/home-page', label: 'Home' },
    ],
  },
  handlers() {
    return {
      beforeSend: {
        visitorLabels(req) {
          req.data.visitorLabels = {
            language: req.t('Language'),
            notFound: req.t('Page not found'),
            unavailable: req.t('Page unavailable'),
            home: req.t('Home'),
          }
        },
      },
    }
  },
  extendRestApiRoutes(self) {
    return {
      put(superPut, req, id) {
        authorizePageManagement(self.apos, req)
        return superPut(req, id)
      },
    }
  },
  extendMethods(self) {
    return {
      getBrowserData(superGet, req) {
        const data = superGet(req)
        if (editsOnlyContent(req)) data.canLocalize = false
        return data
      },
      patch(superPatch, req, ...args) {
        authorizePagePatch(self.apos, req)
        return superPatch(req, ...args)
      },
      ...Object.fromEntries(managementMethods.map(name => [name, (run, req, ...args) => {
        authorizePageManagement(self.apos, req)
        return run(req, ...args)
      }])),
    }
  },
}
