const formIds = [
  ['Company contact', 'contact'],
  ['Project inquiry', 'project-inquiry'],
  ['Document request', 'document-request'],
  ['External reporting links', 'reporting-links'],
]

export const formFieldsDefinition = {
  formId: {
    type: 'select',
    label: 'Form',
    def: 'contact',
    choices: formIds.map(([label, value]) => ({ label, value })),
  },
  hideContactDetails: {
    type: 'boolean',
    label: 'Hide contact details',
    def: false,
  },
  reportingLinks: {
    type: 'array',
    label: 'Reporting links',
    titleField: 'title',
    if: { formId: 'reporting-links' },
    fields: {
      add: {
        title: { type: 'string', label: 'Link text', wysiwyg: true, required: true },
        link: { type: 'string', label: 'Link URL', required: true },
      },
    },
  },
}
