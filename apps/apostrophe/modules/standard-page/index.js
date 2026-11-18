import { pageFields } from '../../lib/content-fields.js'

export default {
  extend: '@apostrophecms/page-type',
  options: { label: 'Standard page' },
  fields: pageFields,
}
