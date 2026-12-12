export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Text block' },
  fields: {
    add: {
      heading: { type: 'string', wysiwyg: true, label: 'Heading', required: true, max: 120 },
      body: { type: 'string', wysiwyg: true, label: 'Text', textarea: true, max: 4_000 },
    },
  },
}
