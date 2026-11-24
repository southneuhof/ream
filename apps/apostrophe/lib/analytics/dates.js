const day = 86_400_000
const calendars = new Map()

export function dateInZone(value, timeZone) {
  if (!calendars.has(timeZone)) calendars.set(timeZone, new Intl.DateTimeFormat('en', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }))
  const parts = calendars.get(timeZone).formatToParts(value)
  const { year, month, day } = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${year.padStart(4, '0')}-${month}-${day}`
}

export function addDays(date, offset) {
  return new Date(Date.parse(date) + offset * day).toISOString().slice(0, 10)
}

export function datesIn({ startDate, endDate }) {
  const length = (Date.parse(endDate) - Date.parse(startDate)) / day + 1
  return Array.from({ length: Math.max(0, length) }, (_, index) => addDays(startDate, index))
}

export function reportPeriods(query, now, timeZone, lagDays = 1) {
  const endDate = query.endDate ?? addDays(dateInZone(now, timeZone), -lagDays)
  const startDate = query.startDate ?? addDays(endDate, -27)
  const length = (Date.parse(endDate) - Date.parse(startDate)) / day + 1
  return {
    period: { startDate, endDate },
    comparisonPeriod: { startDate: addDays(startDate, -length), endDate: addDays(startDate, -1) },
  }
}

export function dateStart(date, timeZone) {
  // Resolve the local midnight with offset changes at day boundaries.
  const target = Date.parse(date)
  const format = new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'longOffset' })
  const offsetAt = time => {
    const zone = format.formatToParts(time).find(part => part.type === 'timeZoneName').value
    const [hours = 0, minutes = 0] = zone.slice(4).split(':').map(Number)
    const sign = zone.startsWith('GMT-') ? -1 : 1
    return sign * (hours * 60 + minutes) * 60_000
  }
  return new Date(target - offsetAt(target - offsetAt(target)))
}
