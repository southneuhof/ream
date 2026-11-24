(() => {
  const root = document.querySelector('[data-ream-analytics]')
  if (!root) return
  const prompt = root.querySelector('[data-analytics-prompt]')
  const preferences = root.querySelector('[data-analytics-preferences]')
  const key = 'ream.analytics.consent'
  let consent
  try { consent = localStorage.getItem(key) } catch {}

  function showPrompt(show) {
    prompt.hidden = !show
    preferences.hidden = show
  }

  function track() {
    window.dataLayer = window.dataLayer || []
    function gtag() { window.dataLayer.push(arguments) }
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

  root.querySelector('[data-analytics-accept]').addEventListener('click', () => {
    try { localStorage.setItem(key, 'allowed') } catch {}
    showPrompt(false)
    if (consent !== 'allowed') track()
    consent = 'allowed'
  })
  root.querySelector('[data-analytics-reject]').addEventListener('click', () => {
    try { localStorage.setItem(key, 'denied') } catch {}
    if (consent === 'allowed') location.reload()
    consent = 'denied'
    showPrompt(false)
  })
  preferences.addEventListener('click', () => showPrompt(true))
  root.hidden = false
  showPrompt(consent !== 'allowed' && consent !== 'denied')
  if (consent === 'allowed') track()
})()
