function editable(button) {
  return button.isConnected && apos.adminBar.editMode && button.dataset.docId === apos.adminBar.contextId
}

function setImage(button, value) {
  const image = button.querySelector('img')
  if (value) image.src = value
  else image.removeAttribute('src')
  image.hidden = !value
  button.querySelector('span').hidden = !!value
  button.setAttribute('aria-label', value ? 'Replace image' : 'Add image')
  apos.bus.$emit('field-edited', { docId: button.dataset.docId, patchKey: button.dataset.sectionImage, value })
}

export default function sectionEditor() {
  document.addEventListener('click', async event => {
    const target = event.target
    const button = target.closest('[data-section-image]')
    if (!button || !editable(button)) return
    event.preventDefault()
    const moduleName = '@apostrophecms/image'
    const [record] = await apos.modal.execute(apos.modules[moduleName].components.managerModal, {
      moduleName,
      chosen: [],
      relationshipField: { max: 1 },
    }) || []
    const attachment = record?.attachment
    const value = attachment?._urls?.original || attachment?._urls?.full || attachment?._url
    const previous = button.querySelector('img').getAttribute('src') || ''
    if (!value || previous === value || !editable(button)) return
    const { docId, sectionImage: patchKey } = button.dataset
    setImage(button, value)
    apos.bus.$emit('context-edited', {
      patch: { [patchKey]: value },
      inverse: { [patchKey]: previous },
      target: { kind: 'field', docId, patchKey },
    })
  }, true)

  apos.bus.$on('context-history-apply', event => {
    for (const button of document.querySelectorAll('[data-section-image]')) {
      const { sectionImage } = button.dataset
      if (editable(button) && Object.hasOwn(event.patch, sectionImage)) {
        setImage(button, event.patch[sectionImage])
        event.claim()
      }
    }
  })
}
