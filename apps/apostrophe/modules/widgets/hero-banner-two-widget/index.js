import { projectSelection, banner } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Hero and project finder' },
  fields: { add: { ...banner, ...projectSelection } },
}
