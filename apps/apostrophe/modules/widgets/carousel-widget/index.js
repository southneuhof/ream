import { checkbox, select, image, heading, cards } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Carousel' },
  fields: { add: {
    ...heading, items: cards('Slides'),
    timeline: checkbox('Timeline'),
    navigation: select('Navigation position', ['bottom', 'top', 'center']),
    namedTabs: checkbox('Show slide names'),
    preserveAspect: checkbox('Preserve image aspect ratio'),
  } },
}
