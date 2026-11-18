export default {
  extend: '@apostrophecms/piece-type',
  options: {
    label: 'Article category',
    pluralLabel: 'Article categories',
    quickCreate: false,
    slugPrefix: 'article-category-',
    publicApiProjection: { title: 1, slug: 1, description: 1 },
  },
  fields: {
    add: {
      sourceKey: { type: 'string', label: 'Import key', readOnly: true },
      description: { type: 'string', label: 'Description', textarea: true },
    },
    group: {
      content: { label: 'Category', fields: ['title', 'description'] },
    },
  },
}
