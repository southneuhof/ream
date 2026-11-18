export default {
  options: { quickCreate: false },
  fields: {
    add: {
      cartaRole: {
        type: 'select',
        label: 'Application role',
        choices: ['administrator', 'publisher', 'author', 'viewer'].map(value => ({ label: value, value })),
      },
    },
  },
}
