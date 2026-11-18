import { checkbox, image, link } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Promotional popup' },
  fields: { add: { image: image(), link, showOnce: checkbox('Show once', true) } },
}
