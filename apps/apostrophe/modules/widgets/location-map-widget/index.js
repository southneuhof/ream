import { copy, text, list, heading, cards } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Location and nearby places' },
  fields: { add: {
    ...heading, embed: text('Map URL'), groups: list('Travel times', { title: copy('Tab'), items: cards('Places') }),
  } },
}
