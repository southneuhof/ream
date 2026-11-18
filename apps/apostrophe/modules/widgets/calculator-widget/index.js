import { heading, priceFields } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Mortgage calculator' },
  fields: { add: { ...heading, prices: priceFields, deposits: priceFields, terms: priceFields } },
}
