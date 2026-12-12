import { heading, categories } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Article listing' },
  fields: { add: {
    ...heading,
    _mainCategories: categories('Listing categories'), _filterCategories: categories('Category tabs'),
  } },
}
