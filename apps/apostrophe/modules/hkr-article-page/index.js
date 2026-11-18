import { sourcePathField } from '../../hkr/destinations.js'

export default {
  extend: '@apostrophecms/piece-page-type',
  options: {
    label: 'Articles index',
    pieceModuleName: 'hkr-article',
    quickCreate: false,
  },
  fields: { add: { sourcePath: sourcePathField } },
}
