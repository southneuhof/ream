export default {
  extend: '@apostrophecms/piece-type',
  options: { label: 'Business category' },
  fields: {
    add: {
      code: { type: 'string', label: 'Code', required: true },
    },
  },
}
