import { readMediaLocation } from '../apps/apostrophe/lib/media-config.js'
import { mediaReadPolicy, mediaWritePolicy } from '../apps/apostrophe/lib/media-storage.js'

const kind = process.argv[2]
if (kind !== 'read' && kind !== 'write') {
  throw new Error('Pass read for the bucket policy or write for the CMS service account policy.')
}
const config = readMediaLocation()
const policy = kind === 'read' ? mediaReadPolicy(config) : mediaWritePolicy(config)
process.stdout.write(JSON.stringify(policy, null, 2) + '\n')
