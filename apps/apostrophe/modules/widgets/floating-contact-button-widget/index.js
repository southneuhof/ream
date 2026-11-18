import { cards } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Project contact links' },
  fields: { add: { items: cards('Contact links') } },
}
