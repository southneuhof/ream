import { copy, text } from '../fields.js'

const flag = label => ({ type: 'boolean', label })
const items = {
  type: 'array', label: 'Entries', titleField: 'title',
  fields: {
    add: {
      title: copy('Title'), subtitle: copy('Subtitle'), description: copy('Description'),
      body: { type: 'richText', label: 'Text', wysiwyg: true },
      image: text('Image URL'), link: text('Link URL'), linkLabel: copy('Link label'),
      attachment: text('File URL'), requestLink: text('Access request URL'),
      requestAccess: flag('Request access'),
    },
  },
}
const choice = (label, values, def) => ({
  type: 'select', label, def, choices: values.map(value => ({ label: value, value })),
})

export const dataListFields = {
  items,
  groups: {
    type: 'array', label: 'Groups', titleField: 'title',
    fields: { add: { title: copy('Group title'), items } },
  },
  layout: choice('Layout', ['list', 'media', 'gallery', 'content', 'card'], 'media'),
  width: choice('Width', ['sm', 'md', 'lg', 'xl', 'full'], 'xl'),
  ratio: choice('Cover shape', ['3/4', '1/1', '2/3'], '3/4'),
  hideOutline: flag('Hide image border'),
  collapsible: flag('Collapsible groups'),
  closed: flag('Start collapsed'),
}
