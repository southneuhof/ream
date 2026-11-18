import { list, icon, link, card } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Quick access links' },
  fields: { add: {
    items: list('Links', { title: card.title, description: card.description, icon, link }),
  } },
}
