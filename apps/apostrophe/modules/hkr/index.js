import { hkrInquiry, hkrInquiryReceipt } from '@carta/contracts'
import { endpoint, parse, RequestError } from '../../lib/http.js'
import { backfillSourcePaths, loadDestinations } from '../../hkr/destinations.js'
import { seedHkr } from '../../hkr/seed.js'
import { migrateWidgetTypes } from '../widgets/migrate-widget-types.js'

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
        },
      },
    }
  },
  routes(self) {
    return {
      post: {
        inquiries: endpoint(hkrInquiryReceipt, null, async req => {
          const { website, ...inquiry } = parse(hkrInquiry, req.body)
          if (website) return { received: true }
          const ip = req.ip
          const createdAt = new Date()
          const recent = await self.inquiries.countDocuments({ ip, createdAt: { $gte: new Date(createdAt.getTime() - 60_000) } })
          if (recent >= 5) throw new RequestError(429, 'too-many-requests', 'Please wait before submitting again.')
          await self.inquiries.insertOne({ ...inquiry, ip, createdAt })
          req.res.status(201)
          return { received: true }
        }),
      },
    }
  },
}
