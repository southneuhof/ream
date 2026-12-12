import { copy, checkbox, image, link } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Promotional popup' },
  fields: { add: { image: image(), alt: copy('Alternative text'), link, showOnce: checkbox('Show once', true) } },
}
