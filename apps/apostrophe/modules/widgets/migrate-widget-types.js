// Frozen list of widget types present before the rename.
const legacyTypes = [
  "hero-banner-two",
  "general-hero-banner",
  "general-banner",
  "content-default",
  "single-media",
  "content-gallery",
  "grid-key-highlights",
  "quote-gallery",
  "quick-access",
  "chart",
  "text-banner",
  "carousel",
  "project-categories",
  "project-highlight-list",
  "project-list",
  "article-highlights",
  "article-list",
  "testimonials",
  "content-banner",
  "popup-banner",
  "product-showcase",
  "location-map",
  "calculator",
  "data-list",
  "form",
  "floating-contact-button",
  "management-directory"
]
const renamedTypes = new Map(legacyTypes.map(type => [`hkr-${type}`, type]))

function renameWidgets(apos, doc) {
  let count = 0
  apos.area.walk(doc, area => {
    for (const widget of area.items ?? []) {
      const renamed = renamedTypes.get(widget.type)
      if (renamed) {
        widget.type = renamed
        count++
      }
    }
  })
  return count
}

// Run with the site stopped and a backup in place. The default is read-only.
export async function migrateWidgetTypes(apos, apply) {
  let docs = 0
  let versions = 0
  let widgets = 0
  await apos.migration.eachDoc({}, async doc => {
    const count = renameWidgets(apos, doc)
    if (!count) return
    docs++
    widgets += count
    if (apply) await apos.doc.db.replaceOne({ _id: doc._id }, doc)
  })
  await apos.docVersions.rewriteVersions(apos.task.getReq(), {}, version => {
    const count = renameWidgets(apos, version.doc)
    if (!count) return null
    versions++
    widgets += count
    return apply ? { doc: version.doc } : null
  })
  return { docs, versions, widgets }
}
