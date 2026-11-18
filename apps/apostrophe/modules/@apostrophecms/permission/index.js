import { may, pageTypes, projectPieces } from '../../../lib/policy.js'

const pages = [...pageTypes, '@apostrophecms/any-page-type', '@apostrophecms/archive-page']
const media = ['@apostrophecms/image', '@apostrophecms/image-tag', '@apostrophecms/file', '@apostrophecms/file-tag']

function managesType(req, action, type, mode) {
  if (!type) return true
  if (projectPieces.includes(type)) {
    if (may(req, 'masters.manage')) return true
    return type === 'hkr-article' && action === 'edit' && mode === 'draft' && may(req, 'pages.edit')
  }
  if (pages.includes(type)) {
    if ((action === 'create' || action === 'delete') && !may(req, 'pages.manage')) return false
    return may(req, action === 'publish' || mode === 'published' ? 'pages.publish' : 'pages.edit')
  }
  return media.includes(type) && may(req, 'pages.edit')
}

export default {
  extendMethods(self) {
    return {
      can(superCan, req, action, docOrType, mode) {
        if (!req.user?.cartaRole) return superCan(req, action, docOrType, mode)
        if (action === 'view') {
          if (req.user.cartaRole === 'viewer' && typeof docOrType === 'object' && docOrType?.visibility !== 'public') return false
          return superCan(req, action, docOrType, mode)
        }
        if (action === 'view-draft' || action === 'upload-attachment') {
          return may(req, 'pages.edit') && superCan(req, action, docOrType, mode)
        }
        const type = docOrType?.type || docOrType
        return managesType(req, action, type, mode || req.mode) && superCan(req, action, docOrType, mode)
      },
      criteria(superCriteria, req, action) {
        const base = superCriteria(req, action)
        if (!req.user?.cartaRole) return base
        if (action === 'view') return req.user.cartaRole === 'viewer' ? { ...base, visibility: 'public' } : base
        const types = Object.keys(self.apos.doc.managers).filter(type => managesType(req, action, type, req.mode))
        return { $and: [base, { type: { $in: types } }] }
      },
    }
  },
}
