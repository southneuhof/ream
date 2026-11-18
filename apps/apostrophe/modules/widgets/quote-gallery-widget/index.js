import { text, checkbox, list, image, heading } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Quote gallery' },
  fields: { add: {
    items: list('Quotes', {
      body: { ...heading.body, label: 'Quote' }, title: text('Attribution'),
      subtitle: text('Attribution detail'), image: image(),
    }),
    loop: checkbox('Loop slides'),
    lightText: checkbox('Use light text'),
  } },
}
