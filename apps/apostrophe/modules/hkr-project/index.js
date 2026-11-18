export default {
  extend: '@apostrophecms/piece-type',
  options: { label: 'Project' },
  fields: {
    add: {
      image: { type: 'string', label: 'Image URL' },
      sourcePath: { type: 'string', label: 'Project URL' },
      location: { type: 'string', label: 'Location' },
      description: { type: 'string', label: 'Description', textarea: true },
      _category: { type: 'relationship', label: 'Business category', withType: 'hkr-project-category', max: 1 },
    },
  },
}
