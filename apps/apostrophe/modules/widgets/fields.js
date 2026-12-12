export const text = (label, options = {}) => ({ type: 'string', label, ...options })
export const copy = (label, options) => text(label, { wysiwyg: true, ...options })
export const checkbox = (label, def = false) => ({ type: 'boolean', label, def })
export const select = (label, values, def = values[0]) => ({
  type: 'select',
  label,
  def,
  choices: values.map(value => ({ label: value.replaceAll('-', ' '), value })),
})
export const list = (label, add, titleField = 'title') => ({
  type: 'array',
  label,
  titleField,
  fields: { add },
})

export const image = (label = 'Image URL') => text(label)
export const icon = text('Remix icon class')
export const sectionWidths = ['sm', 'md', 'lg', 'xl', 'full']
export const link = text('Link URL')
export const richTextOptions = {
  toolbar: ['styles', 'bold', 'italic', 'link', 'bulletList', 'orderedList', 'undo', 'redo'],
}
export const heading = {
  title: copy('Heading'),
  subtitle: copy('Subheading'),
  body: {
    type: 'richText',
    wysiwyg: true,
    label: 'Text',
    options: richTextOptions,
  },
  link,
  linkLabel: copy('Link label'),
}
export const media = {
  image: image('Image or video URL'),
  video: checkbox('Use video'),
  embed: text('Embedded player URL'),
}
export const card = {
  title: copy('Title'),
  subtitle: copy('Subtitle'),
  description: copy('Description', { textarea: true }),
  image: image(),
  link,
  attachment: text('File URL'),
}
export const cards = (label) => list(label, card)
export const projectSelection = {
  _filterCategories: {
    type: 'relationship',
    label: 'Category filters',
    withType: 'hkr-project-category',
    builders: { project: { title: 1, code: 1 } },
  },
  _projects: {
    type: 'relationship',
    label: 'Projects',
    withType: 'hkr-project',
    withRelationships: ['_category'],
    builders: { project: { title: 1, sourcePath: 1, image: 1, location: 1, description: 1, categoryIds: 1 } },
  },
}
export const banner = {
  slides: list('Slides', { ...card, video: checkbox('Use video'), mobileImage: image('Mobile image URL'), logo: image('Logo URL') }),
}
export const priceFields = list('Options', { title: text('Label'), value: { type: 'float', label: 'Value', min: 0 } })
export const categories = label => ({
  type: 'relationship',
  label,
  withType: 'hkr-article-category',
  builders: { project: { title: 1, slug: 1 } },
})
