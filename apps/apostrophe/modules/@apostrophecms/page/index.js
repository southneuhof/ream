import { adminPath } from '@carta/contracts'
import { authorizePageManagement, authorizePagePatch, editsOnlyContent } from '../../../lib/page-authorization.js'

const managementMethods = [
  'move', 'share', 'unshare', 'revertDraftToPublished', 'getBatchArchivePatches', 'getBatchRestorePatches',
]

function reserveAdminPath(apos, slug) {
  if (slug === adminPath || slug?.startsWith(adminPath + '/')) {
    throw apos.error('invalid', 'This URL is reserved for the Admin Panel.')
  }
}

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
  handlers(self) {
    return {
      '@apostrophecms/page-type:beforeSave': {
        reserveAdminUrl(req, page) {
          reserveAdminPath(self.apos, page.slug)
        },
      },
      '@apostrophecms/page-type:beforeMove': {
        reserveAdminUrl(req, page, target, position) {
          const parent = position === 'before' || position === 'after' ? target?._ancestors?.[0] : target
          const previousParent = page._ancestors?.[0]
          if (parent?.slug !== '/' || !previousParent) return
          const previousPrefix = self.apos.util.addSlashIfNeeded(previousParent.slug)
          if (page.slug.startsWith(previousPrefix)) {
            reserveAdminPath(self.apos, '/' + page.slug.slice(previousPrefix.length))
          }
        },
      },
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
      insert(superInsert, req, targetId, position, page, options) {
        reserveAdminPath(self.apos, page.slug)
        return superInsert(req, targetId, position, page, options)
      },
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
