import { AsyncLocalStorage } from 'node:async_hooks'
import { DeleteObjectTaggingCommand, PutObjectTaggingCommand } from '@aws-sdk/client-s3'
import { mediaObjectKey } from '../../../lib/media-config.js'
import { archiveTag, archivedValue, createMediaClient } from '../../../lib/media-storage.js'

export default {
  extendMethods(self) {
    return {
      async getInstance(superGetInstance, options) {
        const instance = await superGetInstance(options)
        const config = self.options.media
        if (!config) return instance

        const client = self.mediaClient ??= createMediaClient(config)
        const repair = self.mediaRepair ??= new AsyncLocalStorage()
        instance.disable = (path, callback) => setArchived(path, true).then(() => callback(null), callback)
        instance.enable = (path, callback) => setArchived(path, false).then(() => callback(null), callback)
        return instance

        async function setArchived(path, archived) {
          try {
            const key = mediaObjectKey(config, path.slice(1))
            if (!key || !path.startsWith('/attachments/')) throw new Error('Invalid attachment path.')
            const object = { Bucket: config.bucket, Key: key }
            const command = archived
              ? new PutObjectTaggingCommand({
                ...object,
                Tagging: { TagSet: [{ Key: archiveTag, Value: archivedValue }] },
              })
              : new DeleteObjectTaggingCommand(object)
            await client.send(command)
          } catch (error) {
            repair.getStore()?.push(error)
            self.apos.util.warn(`Unable to ${archived ? 'archive' : 'restore'} media ${path}: ${error.name}`)
            throw error
          }
        }
      },
    }
  },
  methods(self) {
    return {
      async reconcileMedia() {
        const { attachment } = self.apos
        const records = await attachment.db.find({ archived: { $in: [true, false] } }).toArray()
        const failures = []
        await self.mediaRepair.run(failures, async () => {
          for (const record of records) {
            await attachment.alterAttachment(record, record.archived ? 'disable' : 'enable')
          }
        })
        if (failures.length) throw new AggregateError(failures, 'Could not reconcile all MinIO archive tags.')
        return records.length
      },
    }
  },
  handlers(self) {
    return {
      'apostrophe:destroy': {
        destroyMediaClient() {
          self.mediaClient?.destroy()
        },
      },
    }
  },
}
