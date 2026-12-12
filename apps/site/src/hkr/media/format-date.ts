export const articleDateFormat = {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
} satisfies Intl.DateTimeFormatOptions

export function formatDate(date: string, languageTag: string) {
  return new Intl.DateTimeFormat(languageTag, articleDateFormat).format(new Date(date))
}
