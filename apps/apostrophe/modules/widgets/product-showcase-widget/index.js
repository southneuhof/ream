import { text, list, icon, heading, card, cards } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Property unit showcase' },
  fields: { add: {
    ...heading,
    groups: list('Clusters', {
      title: text('Cluster'),
      tabs: list('Tabs', {
        ...card,
        contentTitle: text('Heading'),
        linkLabel: text('Link label'),
        embed: text('Embedded player URL'),
        items: cards('Media'),
        features: list('Features', { ...card, icon: text('Icon') }),
      }),
    }),
  } },
}
