import { list, image, heading, card } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Testimonials' },
  fields: { add: {
    ...heading,
    items: list('Testimonials', { title: card.title, subtitle: card.subtitle, image: card.image, body: heading.body }),
  } },
}
