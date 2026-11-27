import { S3Client } from '@aws-sdk/client-s3'
export { readMediaConfig } from './media-config.js'

export const archiveTag = 'ream-state'
export const archivedValue = 'archived'

export function createMediaClient({ endpoint, key, secret, region }) {
  return new S3Client({
    endpoint,
    region,
    forcePathStyle: true,
    credentials: { accessKeyId: key, secretAccessKey: secret },
  })
}

export function mediaReadPolicy({ bucket, prefix }) {
  const root = `arn:aws:s3:::${bucket}/${prefix}`
  return {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: '*',
        Action: 's3:GetObject',
        Resource: [root + '/attachments/*', root + '/hkr/media/*'],
      },
      {
        Effect: 'Deny',
        Principal: '*',
        Action: 's3:GetObject',
        Resource: root + '/attachments/*',
        Condition: { StringEquals: { [`s3:ExistingObjectTag/${archiveTag}`]: archivedValue } },
      },
    ],
  }
}

export function mediaWritePolicy({ bucket, prefix }) {
  const resource = 'arn:aws:s3:::' + bucket
  return {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Action: 's3:GetBucketLocation',
        Resource: resource,
      },
      {
        Effect: 'Allow',
        Action: 's3:ListBucket',
        Resource: resource,
        Condition: { StringLike: { 's3:prefix': [prefix + '/attachments/*', prefix + '/hkr/media/*'] } },
      },
      {
        Effect: 'Allow',
        Action: [
          's3:GetObject', 's3:PutObject', 's3:DeleteObject', 's3:AbortMultipartUpload',
          's3:GetObjectTagging', 's3:PutObjectTagging', 's3:DeleteObjectTagging',
        ],
        Resource: [resource + '/' + prefix + '/attachments/*', resource + '/' + prefix + '/hkr/media/*'],
      },
    ],
  }
}
