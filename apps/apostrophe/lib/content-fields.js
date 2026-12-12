import { sectionTypes } from '../modules/widgets/types.js'

export const pageFields = {
  add: {
    seoDescription: { type: 'string', label: 'Search description', max: 160 },
    main: {
      type: 'area',
      label: 'Page content',
      options: {
        widgets: {
          ...Object.fromEntries(sectionTypes.map(type => [type, {}])),
          '@apostrophecms/image': {},
          '@apostrophecms/rich-text': {},
        },
      },
    },
  },
}
