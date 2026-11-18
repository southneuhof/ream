import { heading, media } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Text banner' },
  fields: { add: { ...heading, ...media } },
}
