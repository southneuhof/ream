import { randomUUID } from 'node:crypto'
import { addDays, dateInZone, datesIn } from './dates.js'
import { GoogleReportingError, searchTimezone } from './google.js'

const refreshDays = { search: 7, ga4: 4 }
const dataLagDays = { search: 3, ga4: 1 }
const historyMonths = 16

export function sourceStatus(overrides = {}) {
  return {
    state: 'unconfigured', timezone: null, lastAttemptAt: null, lastSuccessAt: null,
    firstAvailableDate: null, lastAvailableDate: null, limited: false,
    ...overrides,
  }
}

async function importPeriods(store, sourceKey, source, timezone, now, { historyRefresh = false, projectDimension } = {}) {
  const today = dateInZone(now, timezone)
  const latest = addDays(today, -dataLagDays[source])
  const start = new Date(today + 'T00:00:00Z')
  start.setUTCDate(1)
  start.setUTCMonth(start.getUTCMonth() - historyMonths)
  const lastOfMonth = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate()
  start.setUTCDate(Math.min(Number(today.slice(-2)), lastOfMonth))
  const startDate = start.toISOString().slice(0, 10)
  const refreshStartDate = addDays(latest, 1 - refreshDays[source])
  const endDate = historyRefresh ? addDays(refreshStartDate, -1) : latest
  const existing = await store.slices.find({
    sourceKey, date: { $gte: startDate, $lt: refreshStartDate },
  }).project({ date: 1, hasData: 1, projectDimension: 1 }).toArray()
  const dates = new Set(existing.filter(item => {
    if (historyRefresh && !item.hasData) return false
    return projectDimension !== 'compatible' || !['unsupported', 'unavailable'].includes(item.projectDimension)
  }).map(item => item.date))
  const missing = []
  for (const date of datesIn({ startDate, endDate })) {
    if (dates.has(date)) continue
    const previous = missing.at(-1)
    if (previous && addDays(previous.endDate, 1) === date) previous.endDate = date
    else missing.push({ startDate: date, endDate: date })
  }
  return missing
}

export async function analyticsStore(db) {
  const [status, slices, rows, paths, inquiries] = await Promise.all([
    db.collection('cartaAnalyticsStatus'),
    db.collection('cartaAnalyticsSlices'),
    db.collection('cartaAnalyticsRows'),
    db.collection('cartaAnalyticsPaths'),
    db.collection('hkrInquiries'),
  ])
  // The PostgreSQL adapter creates schemas and tables on first use.
  await status.findOne({ _id: 'initialization' })
  await slices.createIndex({ sourceKey: 1, date: 1 })
  await rows.createIndex({ batch: 1 })
  await rows.createIndex({ sourceKey: 1 })
  await paths.createIndex({ origin: 1 })
  await inquiries.createIndex({ createdAt: 1 }, { type: 'date' })
  return { status, slices, rows, paths, inquiries }
}

export async function storedSourceStatus(store, key, configured, timezone = null) {
  if (!key) return sourceStatus()
  const status = await store.status.findOne({ _id: key })
  return sourceStatus({
    state: 'pending', timezone, ...status?.data,
    ...(!configured && { state: 'unconfigured' }),
  })
}

async function replaceSlice(store, sourceKey, snapshot) {
  const { date, timezone, hasData, limited, projectDimension } = snapshot
  const _id = JSON.stringify([sourceKey, date])
  let rows = snapshot.rows
  if (projectDimension === 'unavailable' || projectDimension === 'unsupported') {
    const previous = await store.slices.findOne({ _id })
    if (previous?.batch) {
      const chunks = await store.rows.find({ batch: previous.batch }).toArray()
      rows = rows.concat(chunks.flatMap(chunk => chunk.rows.filter(row => row.level === 'project')))
    }
  }
  const batch = rows.length ? randomUUID() : null
  const storedAt = new Date()
  // Chunks can be written independently. One pointer publishes the complete date.
  for (let offset = 0; offset < rows.length; offset += 250) {
    await store.rows.insertOne({
      _id: `${batch}:${offset}`, batch, sourceKey, storedAt,
      rows: rows.slice(offset, offset + 250),
    })
  }
  await store.slices.replaceOne({ _id }, {
    _id, sourceKey, date, timezone, hasData: hasData || rows.length > 0, limited, batch,
    ...(projectDimension && { projectDimension }),
  }, { upsert: true })
}

export async function* readSlices(store, sourceKey, { startDate, endDate }) {
  if (!sourceKey) return
  const snapshots = await store.slices.find({
    sourceKey, date: { $gte: startDate, $lte: endDate },
  }).sort({ date: 1 }).toArray()
  for (let offset = 0; offset < snapshots.length; offset += 14) {
    const page = snapshots.slice(offset, offset + 14)
    const batches = page.map(({ batch }) => batch).filter(Boolean)
    const chunks = batches.length ? await store.rows.find({ batch: { $in: batches } }).toArray() : []
    const byBatch = new Map(batches.map(batch => [batch, []]))
    for (const { batch, rows } of chunks) byBatch.get(batch).push(...rows)
    for (const { date, timezone, batch } of page) yield { date, timezone, rows: byBatch.get(batch) ?? [] }
  }
}

async function cleanOldBatches(store, sourceKey, now) {
  const cutoff = new Date(now.getTime() - 86_400_000)
  const snapshots = await store.slices.find({ sourceKey, batch: { $ne: null } }).project({ batch: 1 }).toArray()
  await store.rows.deleteMany({
    sourceKey, storedAt: { $lt: cutoff }, batch: { $nin: snapshots.map(({ batch }) => batch) },
  })
}

export async function importSource({ store, provider, source, period, now = new Date() }) {
  const sourceKey = provider.keys[source]
  const configured = provider.configured[source]
  if (!configured) return storedSourceStatus(store, sourceKey, configured)
  const prior = await store.status.findOne({ _id: sourceKey })
  const last = sourceStatus({ timezone: source === 'search' ? searchTimezone : null, ...prior?.data })
  let timezone = last.timezone
  let projectDimension = last.projectDimension
  let projectFailure
  let historyRefresh = prior?.historyRefresh
  let failure
  let imported = 0
  async function importRanges(ranges) {
    for (const range of ranges) {
      for await (const snapshot of provider[source](range, now)) {
        await replaceSlice(store, sourceKey, snapshot)
        timezone = snapshot.timezone
        projectDimension = snapshot.projectDimension
        if (projectDimension === 'unavailable' || (projectDimension === 'unsupported' && !projectFailure)) {
          projectFailure = projectDimension
        }
        imported++
      }
    }
  }

  try {
    if (!timezone) {
      const connection = await provider.check(source, now)
      timezone = connection.timezone
      projectDimension = connection.projectDimension
    }
    const compatibility = source === 'ga4' ? await provider.checkProjectDimension() : undefined
    const periods = period ? [period] : await importPeriods(store, sourceKey, source, timezone, now, { projectDimension: compatibility })
    await importRanges(periods)
    if (source === 'search' && !period && historyRefresh !== 'complete') {
      const wasEmpty = last.lastSuccessAt && last.firstAvailableDate === null
      if (historyRefresh === 'pending' || (wasEmpty && await store.slices.findOne({ sourceKey, hasData: true }))) {
        historyRefresh = 'pending'
        await importRanges(await importPeriods(store, sourceKey, source, timezone, now, { historyRefresh: true }))
        historyRefresh = 'complete'
      }
    }
  } catch (error) {
    if (!(error instanceof GoogleReportingError)) throw error
    failure = error
  }

  const available = { sourceKey, hasData: true }
  const [first, lastDate, limited] = await Promise.all([
    store.slices.find(available).sort({ date: 1 }).limit(1).toArray(),
    store.slices.find(available).sort({ date: -1 }).limit(1).toArray(),
    store.slices.findOne({ sourceKey, limited: true }),
  ])
  const data = sourceStatus({
    state: failure?.state ?? (first.length ? 'ready' : 'empty'),
    timezone,
    lastAttemptAt: now.toISOString(),
    lastSuccessAt: imported ? now.toISOString() : last.lastSuccessAt,
    firstAvailableDate: first[0]?.date ?? null,
    lastAvailableDate: lastDate[0]?.date ?? null,
    limited: Boolean(limited),
    ...(projectDimension && { projectDimension: projectFailure ?? projectDimension }),
  })
  await store.status.replaceOne({ _id: sourceKey }, {
    _id: sourceKey, data, ...(historyRefresh && { historyRefresh }),
  }, { upsert: true })
  await cleanOldBatches(store, sourceKey, now)
  return data
}
