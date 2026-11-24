import { masterKinds, type Master, type MasterKind } from '@carta/contracts'

export type PieceSection = 'masters' | 'editorial'

export const masterData = {
  projects: { title: 'Projects', singular: 'project', section: 'masters' },
  'project-categories': { title: 'Business Categories', singular: 'business category', section: 'masters' },
  articles: { title: 'Articles', singular: 'article', section: 'editorial' },
  'article-categories': { title: 'Article Categories', singular: 'article category', section: 'editorial' },
} satisfies Record<MasterKind, { title: string; singular: string; section: PieceSection }>

export const masterPermission = 'masters.manage'
export const masterEntries = masterKinds.options.map(kind => ({ kind, ...masterData[kind] }))

export function masterPublicationStatus(record: Pick<Master, 'published' | 'modified'>) {
  if (!record.published) return 'Draft'
  return record.modified ? 'Changes pending' : 'Published'
}
