import { text, checkbox, select, list, image, icon, sectionWidths, heading, media, card } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Content gallery' },
  fields: { add: {
    ...heading,
    mediaType: select('Gallery media type', ['image', 'embed', 'icon']),
    items: list('Media', {
      source: text('Image URL, player URL, or Remix icon class'), title: card.title, subtitle: card.subtitle,
    }),
    width: select('Width', sectionWidths, 'md'),
    align: select('Text alignment', ['left', 'center', 'right'], 'center'),
    layout: select('Layout', ['vertical', 'horizontal']),
    imageFirst: checkbox('Place gallery first'),
    outlineImage: checkbox('Outline images', true),
    removeMargin: checkbox('Remove text margins'),
    linkAlign: select('Link alignment', ['left', 'center', 'right']),
    linkStyle: select('Link style', ['button', 'text']),
  } },
}
