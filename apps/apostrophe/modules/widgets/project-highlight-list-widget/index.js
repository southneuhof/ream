import { checkbox, heading, projectSelection } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Project highlights' },
  fields: { add: { ...heading, ...projectSelection, filters: checkbox('Enable filters', true) } },
}
