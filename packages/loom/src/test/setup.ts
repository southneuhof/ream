import type {} from 'vitest/jsdom'

jsdom.virtualConsole.removeAllListeners('jsdomError')
jsdom.virtualConsole.on('jsdomError', (error: Error & { type?: string; detail?: unknown }) => {
  if (error.type === 'css parsing' && typeof error.detail === 'string' && error.detail.startsWith('@layer ui-sdk {')) return
  console.error(error.stack, error.detail)
})

if (!Element.prototype.getAnimations) {
  Object.defineProperty(Element.prototype, 'getAnimations', { configurable: true, value: () => [] })
}

if (!Element.prototype.scrollIntoView) {
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: () => undefined })
}

if (!globalThis.CSS) {
  Object.defineProperty(globalThis, 'CSS', { configurable: true, value: { supports: () => false } })
}

if (!CSS.escape) {
  Object.defineProperty(CSS, 'escape', {
    configurable: true,
    value: (value: string) => Array.from(value, (character, index) => {
      const code = character.charCodeAt(0)
      if (code === 0) return '\ufffd'
      const digit = code >= 48 && code <= 57
      if (code < 32 || code === 127 || (digit && (index === 0 || (index === 1 && value.startsWith('-'))))) {
        return '\\' + code.toString(16) + ' '
      }
      if (value === '-') return '\\-'
      return code >= 128 || /^[\w-]$/.test(character) ? character : '\\' + character
    }).join(''),
  })
}
