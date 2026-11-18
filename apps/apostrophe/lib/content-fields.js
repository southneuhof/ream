export const pageFields = {
  add: {
    seoDescription: { type: 'string', label: 'Search description', max: 160 },
    main: {
      type: 'area',
      label: 'Page content',
      options: {
        widgets: { 'text-block': {}, '@apostrophecms/image': {} },
      },
    },
  },
}
