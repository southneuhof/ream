(() => {
  const root = document.querySelector('[data-ream-analytics]')
  if (!root) return
  const prompt = root.querySelector('[data-analytics-prompt]')
  const preferences = root.querySelector('[data-analytics-preferences]')
  const key = 'ream.analytics.consent'
  const submissionEvents = JSON.parse(root.dataset.submissionEvents || '{}')
  const trackedSubmissions = new Set()
  let consent
  try { consent = localStorage.getItem(key) } catch {}

  function showPrompt(show) {
    prompt.hidden = !show
    preferences.hidden = show
  }

  function gtag() { window.dataLayer.push(arguments) }

  function track() {
    window.dataLayer = window.dataLayer || []
    gtag('set', {
      send_page_view: false,
      page_location: root.dataset.pageLocation,
      page_referrer: '',
    })
    gtag('js', new Date())
    gtag('config', root.dataset.measurementId, {
      send_page_view: false,
      page_location: root.dataset.pageLocation,
      page_referrer: '',
    })
    gtag('event', 'page_view', {
      page_location: root.dataset.pageLocation,
      page_referrer: '',
    })
    const script = document.createElement('script')
    script.async = true
    script.referrerPolicy = 'no-referrer'
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(root.dataset.measurementId)
    document.head.append(script)
  }

  document.addEventListener('ream:hkr-submission', event => {
    if (consent !== 'allowed') return
    const { id, form, projectId } = event.detail ?? {}
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,150}$/.test(id) || !Object.hasOwn(submissionEvents, form)) return
    if (trackedSubmissions.has(id)) return
    trackedSubmissions.add(id)
    try {
      const receiptKey = 'ream.analytics.submission.' + id
      if (sessionStorage.getItem(receiptKey)) return
      sessionStorage.setItem(receiptKey, '1')
    } catch {}
    const params = typeof projectId === 'string' && /^[a-zA-Z0-9_-]{1,150}$/.test(projectId) && form === 'project-inquiry'
      ? { project_id: projectId }
      : {}
    gtag('event', submissionEvents[form], params)
  })

  document.addEventListener('click', event => {
    if (consent !== 'allowed' || !root.dataset.contactLinkEvent || !(event.target instanceof Element)) return
    const link = event.target.closest('.hkr-site a[href]')
    if (!link) return
    let url
    try { url = new URL(link.href) } catch { return }
    let method
    if (url.protocol === 'mailto:') method = 'email'
    if (url.protocol === 'tel:') method = 'phone'
    if (url.protocol === 'https:' && (
      (url.hostname === 'wa.me' && /^\/\+?\d+\/?$/.test(url.pathname)) ||
      (url.hostname === 'api.whatsapp.com' && url.pathname === '/send' && /^\+?\d+$/.test(url.searchParams.get('phone') ?? ''))
    )) method = 'whatsapp'
    if (method) gtag('event', root.dataset.contactLinkEvent, { contact_method: method })
  })

  root.querySelector('[data-analytics-accept]').addEventListener('click', () => {
    try { localStorage.setItem(key, 'allowed') } catch {}
    showPrompt(false)
    if (consent !== 'allowed') track()
    consent = 'allowed'
  })
  root.querySelector('[data-analytics-reject]').addEventListener('click', () => {
    try { localStorage.setItem(key, 'denied') } catch {}
    const wasAllowed = consent === 'allowed'
    consent = 'denied'
    if (wasAllowed) location.reload()
    showPrompt(false)
  })
  preferences.addEventListener('click', () => showPrompt(true))
  root.hidden = false
  showPrompt(consent !== 'allowed' && consent !== 'denied')
  if (consent === 'allowed') track()
})()
