import { copy, text, list, icon, link, heading, card } from '../fields.js'
import { formFieldsDefinition } from './form-fields-definition.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Contact form' },
  fields: { add: {
    ...heading,
    ...formFieldsDefinition,
    contactTitle: copy('Contact heading'),
    contactIntro: copy('Contact introduction', { textarea: true }),
    contacts: list('Contact details', { ...card, icon: text('Icon') }),
    social: list('Social links', { link, icon: text('Icon') }, 'icon'),
    confirmation: text('Confirmation message'),
  } },
}
