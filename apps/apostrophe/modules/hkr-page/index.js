import { pageFields } from '../../lib/content-fields.js'
import { sourcePathField } from '../../hkr/destinations.js'
import { sectionTypes } from '../widgets/types.js'

export default {
  extend: '@apostrophecms/page-type',
  options: { label: 'HK Realtindo page' },
  fields: {
    add: {
      ...pageFields.add,
      main: {
        ...pageFields.add.main,
        options: {
          widgets: {
            ...Object.fromEntries(sectionTypes.map(type => [type, {}])),
            ...pageFields.add.main.options.widgets,
            '@apostrophecms/rich-text': {},
          },
        },
      },
      hideNavbar: { type: 'boolean', label: 'Hide navigation', def: false },
      hideFooter: { type: 'boolean', label: 'Hide footer', def: false },
      navigationGroup: { type: 'boolean', label: 'Navigation group only', def: false },
      sourcePath: sourcePathField,
    },
  },
}
