/**
 * @param {{ _coverImage?: unknown, thumbnail?: unknown }} article
 */
export function articleCoverUrl(article) {
  const image = Array.isArray(article._coverImage) ? article._coverImage[0] : null
  const attachment = image?.attachment
  const original = attachment?._urls?.original ?? attachment?._urls?.full ?? attachment?._url
  return typeof original === 'string' && original ? original
    : typeof article.thumbnail === 'string' ? article.thumbnail
      : ''
}
