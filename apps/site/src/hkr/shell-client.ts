class HkrShell extends HTMLElement {
  #events?: AbortController
  #editorObserver?: MutationObserver
  #editorSize?: ResizeObserver
  #navTimer?: number

  connectedCallback() {
    this.#events = new AbortController()
    const { signal } = this.#events
    const desktop = this.querySelector<HTMLElement>('.hkr-desktop')
    const mobile = this.querySelector<HTMLElement>('.hkr-mobile')
    const backdrop = desktop?.querySelector<HTMLElement>('[data-nav-backdrop]')

    const navTriggers = this.querySelectorAll<HTMLElement>('[data-nav-open]')
    for (const trigger of navTriggers) {
      trigger.addEventListener('mouseenter', () => this.#queueDesktop(trigger.dataset.navOpen), { signal })
      trigger.addEventListener('focus', () => this.#showDesktop(trigger.dataset.navOpen), { signal })
      trigger.addEventListener('keydown', event => {
        if (event.key !== 'ArrowDown') return
        event.preventDefault()
        const active = this.#showDesktop(trigger.dataset.navOpen)
        active?.querySelector<HTMLElement>('a, button')?.focus()
      }, { signal })
      if (trigger instanceof HTMLButtonElement) {
        trigger.addEventListener('click', () => this.#showDesktop(trigger.dataset.navOpen), { signal })
      }
    }

    for (const category of this.querySelectorAll<HTMLElement>('[data-nav-category]')) {
      category.addEventListener('mouseenter', () => this.#showProjects(category.dataset.navCategory), { signal })
      category.addEventListener('focus', () => this.#showProjects(category.dataset.navCategory), { signal })
      category.addEventListener('keydown', event => {
        if (event.key !== 'ArrowRight') return
        event.preventDefault()
        this.#showProjects(category.dataset.navCategory)?.querySelector<HTMLElement>('a')?.focus()
      }, { signal })
      if (category instanceof HTMLButtonElement) {
        category.addEventListener('click', () => this.#showProjects(category.dataset.navCategory), { signal })
      }
    }
    desktop?.addEventListener('mouseleave', () => this.#queueDesktop(), { signal })
    desktop?.addEventListener('focusout', event => {
      if (!(event.relatedTarget instanceof Node) || !desktop.contains(event.relatedTarget)) this.#queueDesktop()
    }, { signal })
    backdrop?.addEventListener('mouseenter', () => this.#queueDesktop(), { signal })
    backdrop?.addEventListener('click', () => this.#showDesktop(), { signal })

    const mobileToggle = mobile?.querySelector<HTMLButtonElement>('[data-mobile-toggle]')
    mobileToggle?.addEventListener('click', () => this.#showMobile(mobileToggle.getAttribute('aria-expanded') !== 'true'), { signal })
    for (const trigger of mobile?.querySelectorAll<HTMLButtonElement>('[data-mobile-open]') ?? []) {
      trigger.addEventListener('click', () => {
        this.#showMobilePanel(trigger.dataset.mobileOpen)
        mobile?.querySelector<HTMLButtonElement>('[data-mobile-back]')?.focus()
      }, { signal })
    }
    mobile?.querySelector<HTMLButtonElement>('[data-mobile-back]')?.addEventListener('click', () => this.#showMobilePanel(), { signal })
    this.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return
      if (this.hasAttribute('data-mega-open')) {
        const active = desktop?.querySelector<HTMLElement>('[data-nav-open][aria-expanded="true"]')
        this.#showDesktop()
        active?.focus()
        this.#showDesktop()
      } else if (mobileToggle?.getAttribute('aria-expanded') === 'true') {
        this.#showMobile(false)
        mobileToggle.focus()
      }
    }, { signal })

    window.addEventListener('scroll', this.#updateScroll, { signal, passive: true })
    window.addEventListener('resize', this.#updateScroll, { signal, passive: true })
    this.#updateScroll()
    this.#observeEditor()
  }

  disconnectedCallback() {
    this.#events?.abort()
    this.#editorObserver?.disconnect()
    this.#editorSize?.disconnect()
    window.clearTimeout(this.#navTimer)
  }

  #queueDesktop(path?: string) {
    window.clearTimeout(this.#navTimer)
    this.#navTimer = window.setTimeout(() => this.#showDesktop(path), 100)
  }

  #showDesktop(path?: string) {
    window.clearTimeout(this.#navTimer)
    let activePanel: HTMLElement | undefined
    for (const panel of this.querySelectorAll<HTMLElement>('[data-nav-panel]')) {
      panel.hidden = panel.dataset.navPanel !== path
      if (!panel.hidden) activePanel = panel
    }
    for (const trigger of this.querySelectorAll<HTMLElement>('[data-nav-open]')) {
      trigger.setAttribute('aria-expanded', String(trigger.dataset.navOpen === path))
    }
    const backdrop = this.querySelector<HTMLElement>('[data-nav-backdrop]')
    if (backdrop) backdrop.hidden = !activePanel
    this.toggleAttribute('data-mega-open', !!activePanel)
    this.#showProjects()
    return activePanel
  }

  #showProjects(path?: string) {
    let activeProjects: HTMLElement | undefined
    for (const links of this.querySelectorAll<HTMLElement>('[data-nav-projects]')) {
      links.hidden = links.dataset.navProjects !== path
      if (!links.hidden) activeProjects = links
    }
    for (const category of this.querySelectorAll<HTMLElement>('[data-nav-category]')) {
      category.setAttribute('aria-expanded', String(category.dataset.navCategory === path))
    }
    const panel = this.querySelector<HTMLElement>('[data-nav-panel]:not([hidden])')
    this.style.setProperty('--hkr-menu-height', `${panel?.offsetHeight ?? 0}px`)
    return activeProjects
  }

  #showMobile(open: boolean) {
    const navigation = this.querySelector<HTMLElement>('#hkr-mobile-navigation')
    const toggle = this.querySelector<HTMLButtonElement>('[data-mobile-toggle]')
    if (navigation) navigation.hidden = !open
    this.querySelectorAll<HTMLElement>('[data-mobile-language]').forEach(link => { link.hidden = !open })
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(open))
      toggle.setAttribute('aria-label', open ? toggle.dataset.closeLabel ?? 'Menu' : 'Menu')
      const icon = toggle.querySelector('i')
      if (icon) icon.className = open ? 'ri-close-large-line' : 'ri-menu-line'
    }
    this.#showMobilePanel()
  }

  #showMobilePanel(path?: string) {
    const home = this.querySelector<HTMLElement>('[data-mobile-home]')
    const back = this.querySelector<HTMLButtonElement>('[data-mobile-back]')
    const title = back?.querySelector<HTMLElement>('[data-mobile-back-title]')
    const logo = this.querySelector<HTMLElement>('[data-mobile-logo]')
    if (home) home.hidden = !!path
    if (back) back.hidden = !path
    if (logo) logo.hidden = !!path
    for (const panel of this.querySelectorAll<HTMLElement>('[data-mobile-panel]')) {
      panel.hidden = panel.dataset.mobilePanel !== path
      if (!panel.hidden && title) title.textContent = panel.dataset.mobileTitle ?? ''
    }
  }

  #updateScroll = () => {
    const y = window.scrollY
    const height = window.innerHeight
    const bottom = document.documentElement.scrollHeight - height
    const projectContact = this.querySelector('[data-section-project-contact]')
    this.toggleAttribute('data-scrolled', y > 0)
    this.toggleAttribute('data-fab-visible', !projectContact && y >= .1 * height && y <= bottom - .2 * height)
  }

  #observeEditor() {
    const editor = document.getElementById('apos-admin-bar')
    if (!editor) return
    const update = () => {
      const toolbar = editor.querySelector('nav')
      if (!toolbar) return
      this.#editorObserver?.disconnect()
      this.#editorSize = new ResizeObserver(() => {
        this.style.setProperty('--hkr-bar-offset', `${toolbar.getBoundingClientRect().height}px`)
      })
      this.#editorSize.observe(toolbar)
    }
    this.#editorObserver = new MutationObserver(update)
    this.#editorObserver.observe(editor, { subtree: true, childList: true })
    update()
  }
}

if (!customElements.get('hkr-shell')) customElements.define('hkr-shell', HkrShell)
