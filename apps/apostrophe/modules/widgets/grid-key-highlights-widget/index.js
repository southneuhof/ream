import { list, heading, card } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Grid of key highlights' },
  fields: { add: {
    title: heading.title, subtitle: heading.subtitle,
    items: list('Highlights', { title: card.title, subtitle: card.subtitle }),
  } },
}
