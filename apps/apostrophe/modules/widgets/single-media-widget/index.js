import { text, checkbox, select, image, sectionWidths } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Single image' },
  fields: { add: {
    image: image(), alt: text('Alternative text'),
    width: select('Width', sectionWidths, 'full'),
    outlineImage: checkbox('Outline image'),
  } },
}
