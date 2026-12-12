import { copy, text, list, icon, heading, card, cards } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Property unit showcase' },
  fields: { add: {
    ...heading,
    groups: list('Clusters', {
      title: copy('Cluster'),
      tabs: list('Tabs', {
        ...card,
        contentTitle: copy('Heading'),
        linkLabel: copy('Link label'),
        embed: text('Embedded player URL'),
        items: cards('Media'),
        features: list('Features', { ...card, icon: text('Icon') }),
      }),
    }),
  } },
}
