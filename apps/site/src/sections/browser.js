const root = document.querySelector('.page-sections')
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const currency = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })

if (root) {
  const heroes = new Map()
  const reveal = reducedMotion.matches || document.querySelector('#apos-admin-bar') ? null :
    new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.remove('section-reveal-pending')
        reveal.unobserve(entry.target)
      }
    }, { threshold: .05 })

  function startSlideshow(section) {
    const slides = [...section.querySelectorAll('[data-hero-slide]')]
    if (slides.length < 2 || heroes.has(section)) return
    let index = 0
    function select(step = 1) {
      index = (index + step + slides.length) % slides.length
      for (const [position, slide] of slides.entries()) {
        const active = position === index
        slide.dataset.active = String(active)
        slide.setAttribute('aria-hidden', String(!active))
        slide.inert = !active
        const video = slide.querySelector('video')
        if (active) video?.play().catch(() => {})
        else video?.pause()
      }
    }
    const controls = section.querySelector('[data-slide-controls]')
    if (controls) {
      controls.onclick = event => {
        const button = event.target.closest('[data-step]')
        if (button) select(Number(button.dataset.step))
      }
      return
    }
    if (reducedMotion.matches) return
    heroes.set(section, window.setInterval(() => {
      if (!document.hidden && !section.matches(':focus-within') && !window.apos?.adminBar?.editMode) select()
    }, Number(section.dataset.interval) || 10000))
  }

  function updateFilter(section) {
    const active = section.querySelector('[data-filter-tab][aria-pressed="true"]')
    const category = active?.dataset.filterTab ?? section.querySelector('[data-filter-category]')?.value ?? ''
    const location = section.querySelector('[data-filter-location]')?.value ?? ''
    const search = (section.querySelector('[data-filter-search]')?.value ?? '').trim().toLocaleLowerCase('id')
    let count = 0
    for (const card of section.querySelectorAll('[data-filter-card]')) {
      card.hidden = !!((category && category !== card.dataset.category) ||
        (location && location !== card.dataset.location) ||
        (search && !(card.dataset.name || card.textContent).toLocaleLowerCase('id').includes(search)))
      if (!card.hidden) count++
    }
    const wasSearching = section.hasAttribute('data-search-active')
    section.toggleAttribute('data-search-active', !!search)
    for (const group of section.querySelectorAll('[data-filter-group]')) {
      const matching = !!group.querySelector('[data-filter-card]:not([hidden])')
      group.hidden = !!search && !matching
      if (group instanceof HTMLDetailsElement) {
        if (search && matching) group.open = true
        else if (wasSearching && !search) group.open = group.dataset.initialOpen === 'true'
      }
    }
    const empty = section.querySelector('[data-filter-empty]')
    if (empty) empty.hidden = count > 0
    const finder = section.querySelector('[data-finder-results]')
    if (finder) finder.hidden = !(category || location)
  }

  function selectCarousel(section, index, scroll = true) {
    const track = section.querySelector('[data-carousel-track]')
    const slides = [...section.querySelectorAll('[data-carousel-slide]')]
    if (!track || slides.length === 0) return
    const next = (index + slides.length) % slides.length
    section.dataset.activeSlide = next
    for (const button of section.querySelectorAll('[data-carousel-select]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.carouselSelect) === next))
    }
    if (scroll) track.scrollTo({
      left: slides[next].offsetLeft - (track.clientWidth - slides[next].offsetWidth) / 2,
      behavior: reducedMotion.matches ? 'instant' : 'smooth',
    })
  }

  function syncCarousel(track) {
    const section = track.closest('[data-section-carousel]')
    const origin = track.getBoundingClientRect().left + track.clientWidth / 2
    const slides = [...track.querySelectorAll('[data-carousel-slide]')]
    const nearest = slides.reduce((best, slide, index) => {
      const box = slide.getBoundingClientRect()
      const offset = Math.abs(box.left + box.width / 2 - origin)
      return offset < best.offset ? { offset, index } : best
    }, { offset: Infinity, index: 0 })
    selectCarousel(section, nearest.index, false)
  }

  function selectTab(control) {
    const list = control.closest('[role="tablist"]')
    const group = control.closest('[data-section-tabs]')
    for (const button of list.querySelectorAll('[role="tab"]')) button.setAttribute('aria-selected', String(button === control))
    for (const panel of group.querySelectorAll(':scope > [data-tab-panel]')) panel.hidden = panel.id !== control.getAttribute('aria-controls')
  }

  function openPreview(control) {
    if (!control.dataset.imagePreview) return
    const dialog = document.createElement('dialog')
    dialog.className = 'section-popup section-image-preview'
    dialog.setAttribute('aria-label', control.getAttribute('aria-label') || 'Pratinjau')
    const image = new Image()
    image.src = control.dataset.imagePreview
    image.alt = control.getAttribute('aria-label') || ''
    const close = document.createElement('button')
    close.type = 'button'
    close.setAttribute('data-close-dialog', '')
    close.setAttribute('aria-label', 'Tutup')
    close.textContent = '×'
    dialog.append(close, image)
    control.closest('.page-sections').append(dialog)
    dialog.addEventListener('close', () => { dialog.remove(); control.focus() }, { once: true })
    dialog.showModal()
  }

  function initialize() {
    if (reveal) {
      for (const section of document.querySelectorAll('main [data-section]:not([data-reveal-ready])')) {
        section.dataset.revealReady = 'true'
        if (section.matches('[data-section-project-contact], .section-popup-anchor') || section.getBoundingClientRect().top <= window.innerHeight) continue
        section.classList.add('section-reveal-pending')
        reveal.observe(section)
      }
    }
    for (const [element, timer] of heroes) {
      if (element.isConnected) continue
      window.clearInterval(timer)
      heroes.delete(element)
    }
    for (const hero of document.querySelectorAll('[data-section-slideshow]')) startSlideshow(hero)
    for (const carousel of document.querySelectorAll('[data-section-carousel]')) {
      const track = carousel.querySelector('[data-carousel-track]')
      if (track && !track.dataset.sectionScroll) {
        track.dataset.sectionScroll = 'true'
        track.addEventListener('scrollend', () => syncCarousel(track))
      }
    }
    if (window.apos?.adminBar || document.querySelector('#apos-admin-bar')) return
    const promo = document.querySelector('dialog[data-section-popup]')
    if (!promo?.dataset.sectionPopup || promo.open || promo.dataset.presented) return
    promo.dataset.presented = 'true'
    const storage = 'hkr-popup-' + promo.dataset.sectionPopup
    try {
      if (promo.dataset.showOnce === 'true' && localStorage.getItem(storage)) return
      if (promo.dataset.showOnce === 'true') localStorage.setItem(storage, 'true')
    } catch {}
    promo.showModal()
  }

  function calculate(form) {
    const values = new FormData(form)
    const complete = ['price', 'deposit', 'term'].every(field => values.get(field) !== '')
    form.querySelector('[data-calc-results]').hidden = !complete
    form.querySelector('[data-calc-hint]').hidden = complete
    if (!complete) return
    const price = Number(values.get('price'))
    const ratio = Number(values.get('deposit'))
    const term = Number(values.get('term'))
    const deposit = price * ratio
    const loan = price - deposit
    const result = { installment: currency.format(term ? loan / term : 0), term: term + ' Bulan', deposit: currency.format(deposit), loan: currency.format(loan) }
    for (const [key, value] of Object.entries(result)) form.querySelector('[data-calc="' + key + '"]').textContent = value
  }

  document.addEventListener('input', event => {
    const input = event.target
    if (!(input instanceof Element)) return
    if (input.matches('[data-filter-search]')) updateFilter(input.closest('[data-section-filter]'))
  })
  document.addEventListener('change', event => {
    const input = event.target
    if (!(input instanceof Element)) return
    if (input.matches('[data-filter-category], [data-filter-location]')) updateFilter(input.closest('[data-section-filter]'))
    const calculator = input.closest('[data-section-calculator]')
    if (calculator) calculate(calculator)
  })
  document.addEventListener('click', event => {
    const target = event.target
    if (!(target instanceof Element)) return
    if (target.closest('[data-apos-wysiwyg-field-editable]') && target.closest('summary')) event.preventDefault()
    const activeFinder = document.querySelector('[data-section-finder]')
    if (activeFinder && !activeFinder.contains(target)) {
      const results = activeFinder.querySelector('[data-finder-results]')
      if (results) results.hidden = true
    }
    const button = target.closest('button')
    if (!button?.closest('.page-sections')) {
      if (target instanceof HTMLDialogElement && target.classList.contains('section-popup')) target.close()
      return
    }
    if (button.matches('[data-close-dialog]')) button.closest('dialog').close()
    if (button.matches('[data-profile-preview]')) document.getElementById(button.getAttribute('aria-controls'))?.showModal()
    if (button.matches('[data-image-preview]')) openPreview(button)
    if (button.matches('[data-tab-select]')) selectTab(button)
    if (button.matches('[data-carousel-step], [data-carousel-select]')) {
      const carousel = button.closest('[data-section-carousel]')
      const index = button.dataset.carouselSelect ?? Number(carousel.dataset.activeSlide || 0) + Number(button.dataset.carouselStep)
      selectCarousel(carousel, Number(index))
    }
    if (button.matches('[data-filter-tab]')) {
      const section = button.closest('[data-section-filter]')
      for (const tab of section.querySelectorAll('[data-filter-tab]')) tab.setAttribute('aria-pressed', String(tab === button))
      updateFilter(section)
    }
  }, true)
  document.addEventListener('focusin', event => {
    const finder = event.target instanceof Element && event.target.closest('[data-section-finder]')
    if (finder) updateFilter(finder)
  })
  document.addEventListener('keydown', event => {
    const tab = event.target
    if (!(tab instanceof Element) || !tab.matches('[data-tab-select]')) return
    const buttons = [...tab.closest('[role="tablist"]').querySelectorAll('[role="tab"]')]
    const index = buttons.indexOf(tab)
    const navigation = { ArrowRight: (index + 1) % buttons.length, ArrowLeft: (index - 1 + buttons.length) % buttons.length, Home: 0, End: buttons.length - 1 }
    const next = navigation[event.key]
    if (next !== undefined) {
      event.preventDefault()
      buttons[next].focus()
      selectTab(buttons[next])
    }
  })
  document.addEventListener('submit', async event => {
    const form = event.target
    if (!(form instanceof HTMLFormElement)) return
    if (form.matches('[data-section-calculator]')) event.preventDefault()
    if (!form.matches('[data-section-inquiry]')) return
    event.preventDefault()
    const status = form.querySelector('[data-inquiry-status]')
    const submitter = form.querySelector('button[type="submit"]')
    if (submitter.disabled) return
    submitter.disabled = true
    status.hidden = true
    try {
      const session = await fetch('/api/v1/carta/session', { cache: 'no-store' })
      if (!session.ok) throw new Error('The form could not establish a session.')
      const body = Object.fromEntries(new FormData(form))
      const { pageId, pageLocale } = form.dataset
      if (pageId && pageLocale) body.page = { id: pageId, locale: pageLocale }
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!response.ok) throw new Error('Form submission failed.')
      if (response.status === 201) {
        const receipt = await response.json().catch(() => null)
        if (receipt?.submission) document.dispatchEvent(new CustomEvent('ream:hkr-submission', { detail: receipt.submission }))
      }
      form.reset()
      status.textContent = form.dataset.confirmation
      status.dataset.state = 'success'
    } catch {
      status.textContent = form.dataset.failure
      status.dataset.state = 'error'
    } finally {
      submitter.disabled = false
      status.hidden = false
    }
  })
  window.apos?.bus?.$on('refreshed', initialize)
  initialize()
}
