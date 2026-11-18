const formIds = new Map([
  ['cmcitnl3k00249jpxadbq7ycv', 'contact'],
  ['cmcapf7hh00089jxfgaf7p8j6', 'project-inquiry'],
  ['cmd2ijoyn007i9jmj631ge6yb', 'document-request'],
])

const externalReporting = {
  '/pelaporan-backup/whistleblowing-system': [
    { title: 'Buat Laporan Whistleblowing', english: 'Submit a whistleblowing report', link: 'https://wbs.hkrealtindo.com/whistleblowing' },
    { title: 'Lacak Laporan Whistleblowing', english: 'Track a whistleblowing report', link: 'https://wbs.hkrealtindo.com/lacak' },
  ],
  '/pelaporan-backup/gratifikasi': [
    { title: 'Laporkan Gratifikasi', english: 'Report a gratuity', link: 'https://wbs.hkrealtindo.com/gratifikasi' },
  ],
}

export function formFields(path, section, { cleanText, items, entry, link, locale }) {
  const { data, meta } = section
  const formId = formIds.get(data.formType?.id || meta.form_type_id)
  if (!formId) {
    const links = externalReporting[path]
    if (!links) throw new Error('Missing HKR form conversion for ' + path)
    return {
      formId: 'reporting-links',
      reportingLinks: items(links, item => ({
        title: locale === 'en' ? item.english : item.title,
        link: item.link,
      })),
    }
  }
  return {
    formId,
    hideContactDetails: data.contactDetail?.visible === false,
    contactTitle: cleanText(data.contactDetail?.content?.title),
    contactIntro: cleanText(data.contactDetail?.content?.description),
    contacts: items(data.contactDetail?.contact, item => ({ ...entry(item), icon: item.media || '', image: '' })),
    social: items(data.contactDetail?.socialMedia, item => ({ link: link(item.url), icon: item.media || '' })),
    confirmation: cleanText(data.postSubmission?.content?.title || data.postSubmission?.content?.description),
  }
}
