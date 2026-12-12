import { copy, list, image, heading } from '../fields.js'

export default {
  extend: '@apostrophecms/widget-type',
  options: { label: 'Management directory' },
  fields: { add: {
    title: copy('Heading'),
    tabs: list('Groups', {
      title: copy('Group name'),
      profiles: list('Profiles', {
        title: copy('Name'), role: copy('Role'), image: image('Photo URL'), bio: heading.body,
      }),
    }),
  } },
}
