import { checkbox, select, image, heading, media } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Text and media' },
  fields: { add: {
    ...heading,
    ...media,
    align: select('Text alignment', ['left', 'center', 'right']),
    width: select('Width', ['xl', 'lg', 'full']),
    layout: select('Layout', ['vertical', 'horizontal']),
    imageFirst: checkbox('Place media first'),
    outlineImage: checkbox('Outline image'),
    linkAlign: select('Link alignment', ['left', 'center', 'right']),
  } },
}
