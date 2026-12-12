const categoriesKey = '_categories'
const coverKey = '_coverImage'
const dateKey = 'publishedOn'
const pickerSelector = `button[data-article-picker="${categoriesKey}"], button[data-article-picker="${coverKey}"]`
const dateEditorSelector = 'form[data-article-date-editor]'

function isEditable(element) {
  const { docId } = element.dataset
  return docId?.endsWith(':draft') && apos.adminBar?.editMode && apos.adminBar.contextId === docId
}

function renderSelection(button, records, thumbnail = '') {
  button.dataset.value = JSON.stringify(records)
  if (button.dataset.articlePicker === categoriesKey) {
    button.textContent = records.map(record => record.title).join(', ') || 'Add categories'
    return
  }

  button.dataset.thumbnail = thumbnail
  const image = button.querySelector('[data-article-cover]')
  const placeholder = button.querySelector('[data-article-cover-placeholder]')
  const [record] = records
  const attachment = record?.attachment
  const src = attachment?._urls?.original || attachment?._urls?.full || attachment?._url || thumbnail
  image.dataset.legacyAlt ??= image.alt
  image.alt = record?.alt || image.dataset.legacyAlt
  if (src) image.src = src
  else image.removeAttribute('src')
  image.hidden = !src
  placeholder.hidden = !!src
}

function renderDate(editor, value) {
  const input = editor.elements.namedItem(dateKey)
  const date = document.querySelector('[data-article-date] time')
  input.defaultValue = value
  input.value = value
  date.dateTime = value
  date.textContent = new Intl.DateTimeFormat(editor.dataset.languageTag, JSON.parse(editor.dataset.dateFormat)).format(new Date(value))
}

export default function articleMetadata() {
  let choosing = false

  document.addEventListener('click', async event => {
    const dateButton = event.target.closest?.('[data-article-date]')
    if (dateButton) document.getElementById(dateButton.getAttribute('popovertarget'))?.reset()

    const button = event.target.closest?.(pickerSelector)
    if (!button || choosing || !isEditable(button)) return
    event.preventDefault()

    const { articlePicker: patchKey, docId, thumbnail = '' } = button.dataset
    const field = apos.modules['hkr-article'].schema.find(field => field.name === patchKey)
    const managerModal = apos.modules[field.withType].components.managerModal
    const previous = JSON.parse(button.dataset.value)
    choosing = true
    try {
      const selection = await apos.modal.execute(managerModal, {
        title: field.label,
        moduleName: field.withType,
        chosen: previous,
        relationshipField: field,
      })
      if (!Array.isArray(selection) || !button.isConnected || !isEditable(button)) return
      if (field.required && !selection.length) {
        apos.notify('apostrophe:required', { type: 'danger' })
        return
      }

      const records = selection.map(({ _id, aposDocId, title, alt, attachment }) => ({ _id, aposDocId, title, alt, attachment }))
      const replacesLegacy = patchKey === coverKey && records.length > 0 && !!thumbnail
      if (!replacesLegacy && records.length === previous.length && records.every((record, i) => record._id === previous[i]._id)) return

      const patch = { [patchKey]: records }
      const inverse = { [patchKey]: previous }
      if (replacesLegacy) {
        patch.thumbnail = ''
        inverse.thumbnail = thumbnail
      }

      renderSelection(button, records, patch.thumbnail ?? thumbnail)
      apos.bus.$emit('context-edited', { patch, inverse, target: { kind: 'field', docId, patchKey } })
    } finally {
      choosing = false
    }
  })

  document.addEventListener('submit', event => {
    const editor = event.target
    if (!editor.matches?.(dateEditorSelector)) return
    event.preventDefault()
    if (!isEditable(editor)) return

    const input = editor.elements.namedItem(dateKey)
    const { value, defaultValue } = input
    if (!input.validity.valid) return
    editor.hidePopover()
    if (value === defaultValue) return

    renderDate(editor, value)
    apos.bus.$emit('context-edited', {
      patch: { [dateKey]: value },
      inverse: { [dateKey]: defaultValue },
      target: { kind: 'field', docId: editor.dataset.docId, patchKey: dateKey },
    })
  })

  apos.bus.$on('context-history-apply', event => {
    const dateEditor = document.querySelector(dateEditorSelector)
    if (dateEditor && isEditable(dateEditor) && Object.hasOwn(event.patch, dateKey)) {
      renderDate(dateEditor, event.patch[dateKey])
      event.claim()
    }

    for (const button of document.querySelectorAll(pickerSelector)) {
      const { articlePicker, thumbnail } = button.dataset
      if (isEditable(button) && Object.hasOwn(event.patch, articlePicker)) {
        renderSelection(button, event.patch[articlePicker], event.patch.thumbnail ?? thumbnail)
        event.claim()
      }
    }
  })
}
