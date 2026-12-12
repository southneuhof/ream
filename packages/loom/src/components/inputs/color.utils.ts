const clampPercent = (percent: number) => Math.min(100, Math.max(0, percent))

export function alphaPercentToHex(percent: number) {
  return Math.round(clampPercent(percent) / 100 * 255).toString(16).padStart(2, '0').toUpperCase()
}

export function hexAlphaToPercent(alpha: string) {
  return Math.round(Number.parseInt(alpha || 'FF', 16) / 255 * 100)
}

export function normalizeHexColor(value: string) {
  const hex = value.trim().toUpperCase()
  if (/^#[0-9A-F]{6}$/.test(hex)) return `${hex}FF`
  return /^#[0-9A-F]{8}$/.test(hex) ? hex : ''
}

export function sanitizeHexInput(value: string) {
  return value.replace(/[^0-9a-f]/gi, '').slice(0, 6).toUpperCase()
}

export function sanitizePercentInput(value: string) {
  const digits = value.replace(/\D/g, '')
  return digits ? String(clampPercent(Number(digits))) : ''
}
