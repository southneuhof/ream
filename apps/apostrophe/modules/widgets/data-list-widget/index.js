import { checkbox, heading } from '../fields.js'
import { dataListFields } from './data-list.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Report collection' },
  fields: { add: {
    ...heading, searchable: checkbox('Searchable', true), ...dataListFields,
  } },
}
