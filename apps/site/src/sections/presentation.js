const widthClasses = {
  sm: 'max-w-screen-sm',
  md: 'max-w-screen-md',
  lg: 'max-w-screen-lg',
  xl: 'max-w-screen-xl',
}

export function sectionWidth(width) {
  return Object.hasOwn(widthClasses, width) ? widthClasses[width] : ''
}

export function iconClass(value) {
  return typeof value === 'string' && /^ri-[a-z\d-]+$/.test(value) ? value : undefined
}
