import { text, list, image, heading } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Management directory' },
  fields: { add: {
    title: text('Heading'),
    tabs: list('Groups', {
      title: text('Group name'),
      profiles: list('Profiles', {
        title: text('Name'), role: text('Role'), image: image('Photo URL'), bio: heading.body,
      }),
    }),
  } },
}
