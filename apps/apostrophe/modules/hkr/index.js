import { hkrInquiry, hkrInquiryReceipt } from '@carta/contracts'
import { endpoint, parse, RequestError } from '../../lib/http.js'
import { migrateArticleImages } from '../../hkr/article-images.js'
import { backfillSourcePaths, loadDestinations, localeForLanguage } from '../../hkr/destinations.js'
import { backfillImportedArticleBodies } from '../../hkr/seed-articles.js'
import { importHkrFixtureMedia } from '../../hkr/fixture-media.js'
import { seedHkr } from '../../hkr/seed.js'
import { migrateWidgetTypes } from '../widgets/migrate-widget-types.js'

async function submissionPage(apos, req, reference, form) {
  const locales = apos.i18n.filterPrivateLocales({}, apos.i18n.locales)
  if (!reference || !Object.hasOwn(locales, reference.locale)) return null
  const { id, locale } = reference
  const reader = req.clone({ locale, mode: 'published', user: null, data: {}, query: {}, aposParentPageCache: {} })
  const doc = await apos.page.find(reader, { aposDocId: id, type: { $in: ['standard-page', '@apostrophecms/home-page', 'hkr-page'] }, visibility: 'public', navigationGroup: { $ne: true } })
    .archived(false).areas(false).relationships(false).attachments(false).toObject()
  const hasForm = doc?.main?.items?.some(widget => widget.type === 'form' && (widget.formId || 'contact') === form)
  if (!doc?._url || !hasForm) return null
  const url = new URL(doc._url, 'https://example.invalid')
  return { page: { id: doc.aposDocId, locale, path: url.pathname }, sourcePath: doc.sourcePath || doc.slug, reader }
}

async function requestedProject(apos, { sourcePath, reader }) {
  const manager = apos.modules['hkr-project']
  const find = request => manager.find(request, { sourcePath, visibility: 'public' })
    .archived(false).areas(false).relationships(false).attachments(false).project({ aposDocId: 1 }).toObject()
  const project = await find(reader) ?? (reader.locale === apos.i18n.defaultLocale ? null :
    await find(reader.clone({ locale: apos.i18n.defaultLocale })))
  return project?.aposDocId
}

export default {
  async init(self) {
    self.inquiries = await self.apos.db.collection('hkrInquiries')
    await self.inquiries.createIndex({ ip: 1, createdAt: -1 })
  },
  handlers(self) {
    return {
      'apostrophe:ready': {
        registerSourcePathsMigration() {
          self.apos.migration.add('hkr:source-paths', () => backfillSourcePaths(self.apos))
        },
      },
      '@apostrophecms/page:beforeSend': {
        resolveDestinations: req => loadDestinations(self.apos, req),
      },
    }
  },
  tasks(self) {
    return {
      'migrate-widget-types': {
        usage: 'Rename legacy widget types. Dry run by default; use --apply with the site stopped.',
        async task(argv) {
          const result = await migrateWidgetTypes(self.apos, argv.apply === true)
          console.log(JSON.stringify({ apply: argv.apply === true, ...result }))
        },
      },
      seed: {
        usage: 'Seed the public HK Realtindo website.',
        async task() {
          await seedHkr(self.apos)
          console.log(JSON.stringify(await importHkrFixtureMedia(self.apos)))
        },
      },
      'seed-media-demo': {
        usage: 'Seed a small HK Realtindo demo and import its media to MinIO.',
        async task(argv) {
          const demoIds = await seedHkr(self.apos, { mediaDemo: true })
          const result = await importHkrFixtureMedia(self.apos, {
            demoIds,
            manifestFile: typeof argv.manifest === 'string' ? argv.manifest : undefined,
          })
          console.log(JSON.stringify(result))
        },
      },
      'backfill-article-bodies': {
        usage: 'Restore empty article bodies for known imports. Dry run by default; use --apply to save.',
        async task(argv) {
          const apos = self.apos
          const req = apos.task.getReq({ locale: localeForLanguage(apos, 'id'), mode: 'draft' })
          const apply = argv.apply === true
          const versions = await backfillImportedArticleBodies(apos, req, apply)
          console.log(JSON.stringify({ apply, versions }))
        },
      },
      'migrate-article-images': {
        usage: 'Convert imported article images to native widgets. Dry run by default. Use --apply with the site stopped.',
        async task(argv) {
          const apply = argv.apply === true
          const result = await migrateArticleImages(self.apos, apply)
          console.log(JSON.stringify({ apply, ...result }))
        },
      },
    }
  },
  routes(self) {
    return {
      post: {
        inquiries: endpoint(hkrInquiryReceipt, null, async req => {
          const { website, page, sourcePath: _legacySourcePath, ...inquiry } = parse(hkrInquiry, req.body)
          if (website) return { received: true }
          const ip = req.ip
          const createdAt = new Date()
          const recent = await self.inquiries.countDocuments({ ip, createdAt: { $gte: new Date(createdAt.getTime() - 60_000) } })
          if (recent >= 5) throw new RequestError(429, 'too-many-requests', 'Please wait before submitting again.')
          const source = await submissionPage(self.apos, req, page, inquiry.form)
          const projectId = inquiry.form === 'project-inquiry' && source ? await requestedProject(self.apos, source) : undefined
          const saved = await self.inquiries.insertOne({
            ...inquiry, ip, createdAt, attributionVersion: 1,
            ...(source && { page: source.page }),
            ...(projectId && { projectId }),
          })
          req.res.status(201)
          return { received: true, submission: { id: String(saved.insertedId), form: inquiry.form, projectId } }
        }),
      },
    }
  },
}
