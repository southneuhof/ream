import { authorizeContentPatch } from '../../lib/page-authorization.js'
import { may } from '../../lib/policy.js'

export const articleRichTextOptions = {
  toolbar: [
    'styles', 'bold', 'italic', 'underline', 'bulletList', 'orderedList',
    'link', 'image', 'blockquote', 'alignLeft', 'alignCenter', 'alignRight', 'alignJustify',
  ],
  styles: [
    { tag: 'p', label: 'Paragraph' },
    { tag: 'h2', label: 'Heading 2' },
    { tag: 'h3', label: 'Heading 3' },
  ],
}

export default {
  extend: '@apostrophecms/piece-type',
  options: {
    label: 'Article',
    pluralLabel: 'Articles',
    quickCreate: false,
    contextual: true,
    wysiwygFields: ['title', 'excerpt'],
    sort: { publishedOn: -1, title: 1, slug: 1 },
    publicApiProjection: {
      _url: 1,
      title: 1,
      slug: 1,
      excerpt: 1,
      thumbnail: 1,
      _coverImage: 1,
      coverImageIds: 1,
      publishedOn: 1,
      externalUrl: 1,
      _categories: 1,
      categoriesIds: 1,
    },
  },
  extendRestApiRoutes(self) {
    return {
      put(superPut, req, ...args) {
        if (req.user?.cartaRole && !may(req, 'masters.manage')) throw self.apos.error('forbidden')
        return superPut(req, ...args)
      },
    }
  },
  extendMethods(self) {
    return {
      localize(superLocalize, req, ...args) {
        if (req.user?.cartaRole && !may(req, 'masters.manage')) throw self.apos.error('forbidden')
        return superLocalize(req, ...args)
      },
      convertPatchAndRefresh(superPatch, req, ...args) {
        if (req.user?.cartaRole && !may(req, 'masters.manage')) {
          authorizeContentPatch(self.apos, req, /^(?:body|@[A-Za-z0-9_-]+)(?:\.|$)/)
        }
        return superPatch(req, ...args)
      },
    }
  },
  handlers(self) {
    return {
      '@apostrophecms/page:beforeSend': {
        articleMetadataCapability(req) {
          const { piece } = req.data
          if (piece?.type === self.name && piece._edit && may(req, 'masters.manage')) {
            req.data.cartaEditArticleMetadata = true
          }
        },
      },
      beforeSave: {
        protectArchive(req, doc) {
          if ((doc.archived || doc.aposWasArchived) && req.user?.cartaRole && !may(req, 'masters.manage')) {
            throw self.apos.error('forbidden')
          }
        },
      },
    }
  },
  fields: {
    add: {
      publishedOn: { type: 'date', label: 'Display date', required: true },
      excerpt: { type: 'string', label: 'Excerpt', textarea: true },
      thumbnail: { type: 'string', label: 'Cover image URL', max: 2048 },
      _coverImage: {
        type: 'relationship',
        label: 'Cover image',
        withType: '@apostrophecms/image',
        max: 1,
      },
      _categories: {
        type: 'relationship',
        label: 'Categories',
        withType: 'hkr-article-category',
        builders: { project: { title: 1, slug: 1, aposDocId: 1 } },
        required: true,
      },
      body: {
        type: 'area',
        label: 'Article body',
        options: {
          widgets: {
            '@apostrophecms/rich-text': articleRichTextOptions,
            '@apostrophecms/image': {},
          },
        },
      },
      sourceKey: { type: 'string', label: 'Import key', readOnly: true },
      externalUrl: {
        type: 'url',
        label: 'External article URL',
        help: 'Link an imported article preview to its original article.',
      },
    },
    group: {
      content: {
        label: 'Article',
        fields: ['title', 'publishedOn', 'excerpt', '_coverImage', 'thumbnail', '_categories', 'body', 'externalUrl'],
      },
    },
  },
}
