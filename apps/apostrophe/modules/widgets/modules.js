import { sectionTypes } from './types.js'

export default Object.fromEntries(sectionTypes.map(type => [`${type}-widget`, {}]))
