import { pageFields } from '../../lib/content-fields.js'
import { sourcePathField } from '../../hkr/destinations.js'

export default {
  extend: '@apostrophecms/page-type',
  options: { label: 'HK Realtindo page' },
  fields: {
    add: {
      ...pageFields.add,
      hideNavbar: { type: 'boolean', label: 'Hide navigation', def: false },
      hideFooter: { type: 'boolean', label: 'Hide footer', def: false },
      navigationGroup: { type: 'boolean', label: 'Navigation group only', def: false },
      sourcePath: sourcePathField,
    },
  },
}
