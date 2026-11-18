const imageWidths = new Map([['small', 'sm'], ['medium', 'md'], ['large', 'lg'], ['extra-large', 'xl']])
const remixIcon = value => typeof value === 'string' && /^ri-[a-z\d-]+$/.test(value) ? value : ''

export function extraSectionFields(type, {
  data, meta, fields, heading, items, rich, richTextOptions, link, mediaSource, embedSource, cleanText,
}) {
  const content = data.content
  const gallery = data.gallery
  switch (type) {
    case 'single-media':
      return {
        ...fields,
        image: mediaSource(content?.media),
        alt: cleanText(content?.title),
        width: imageWidths.get(meta.size_constraint) ?? 'full',
        outlineImage: !!meta.enable_outline,
      }
    case 'content-gallery': {
      const sources = new Map([
        ['image', mediaSource],
        ['embed', value => embedSource(value) || mediaSource(value)],
        ['icon', remixIcon],
      ])
      const mediaType = sources.has(meta.gallery_media_type) ? meta.gallery_media_type : 'image'
      const source = sources.get(mediaType)
      return {
        ...fields,
        ...heading,
        mediaType,
        items: items(gallery, item => ({
          source: source(item.media),
          title: cleanText(item.title),
          subtitle: cleanText(item.subtitle),
        })),
        width: meta.width_preset || 'md',
        align: meta.content_align || 'center',
        layout: meta.layout_direction || 'vertical',
        imageFirst: meta.content_order === 'image-text',
        outlineImage: !meta.remove_outline_on_images,
        removeMargin: !!meta.remove_margin,
        linkAlign: meta.url_justify || 'left',
        linkStyle: meta.button_type || 'button',
      }
    }
    case 'grid-key-highlights':
      return {
        ...fields,
        title: heading.title,
        subtitle: heading.subtitle,
        items: items(gallery, item => ({
          title: cleanText(item.title),
          subtitle: cleanText(item.subtitle),
        })),
      }
    case 'quote-gallery':
      return {
        ...fields,
        loop: !!meta.loop,
        lightText: !!meta.add_overlay,
        items: items(gallery, item => ({
          title: cleanText(item.title),
          subtitle: cleanText(item.subtitle),
          image: mediaSource(item.media),
          body: rich.sanitizeRichText(item.description || '', richTextOptions),
        })),
      }
    case 'quick-access':
      return {
        ...fields,
        items: items(gallery, item => ({
          title: cleanText(item.title),
          description: cleanText(item.description),
          icon: remixIcon(item.media),
          link: link(item.url),
        })),
      }
    case 'chart':
      return {
        ...fields,
        ...heading,
        chartType: meta.type || 'bar',
        color: meta.color || 'orange',
        width: meta.width_preset || 'lg',
        items: items(gallery?.filter(item => Number.isFinite(item.amount)), item => ({
          label: cleanText(item.label),
          amount: item.amount,
        })),
      }
  }
}
