import { cards } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Business categories' },
  fields: { add: { items: cards('Categories') } },
}
