import { masterKinds, type MasterKind } from '@carta/contracts'

export const masterData = {
  projects: { title: 'Projects', singular: 'project' },
  'project-categories': { title: 'Business Categories', singular: 'business category' },
  articles: { title: 'Articles', singular: 'article' },
  'article-categories': { title: 'Article Categories', singular: 'article category' },
} satisfies Record<MasterKind, { title: string; singular: string }>

export const masterPermission = 'masters.manage'
export const masterEntries = masterKinds.options.map(kind => ({ kind, ...masterData[kind] }))
