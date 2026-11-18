import { checkbox, image, heading, cards } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Company story banner' },
  fields: { add: { ...heading, background: image('Background image'), overlay: checkbox('Dark overlay', true), items: cards('Highlights') } },
}
