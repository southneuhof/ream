import { checkbox, image, heading } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Page banner' },
  fields: { add: { ...heading, background: image('Background image'), overlay: checkbox('Dark overlay', true) } },
}
