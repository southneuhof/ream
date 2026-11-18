export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Text block' },
  fields: {
    add: {
      heading: { type: 'string', label: 'Heading', required: true, max: 120 },
      body: { type: 'string', label: 'Text', textarea: true, max: 4_000 },
    },
  },
}
