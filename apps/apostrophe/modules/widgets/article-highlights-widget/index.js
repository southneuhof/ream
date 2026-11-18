import { heading, categories } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Article highlights' },
  fields: { add: {
    ...heading, _anyCategories: categories('At least one category'), _allCategories: categories('Required categories'),
  } },
}
