import { checkbox, banner } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Project hero' },
  fields: { add: { ...banner, hideContactButton: checkbox('Hide contact button') } },
}
