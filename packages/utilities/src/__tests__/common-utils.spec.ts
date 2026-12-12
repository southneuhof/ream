import { describe, expect, it } from 'vitest'
import { formatLargeNumber } from '../format'
import { dataURItoBlob, getFileExtension, indexCompare } from '../object'
import { storage } from '../storage'
import { parseCode, titleCase } from '../string'

describe('common framework utilities', () => {
  it('converts kebab and snake labels to title case', () => {
    expect(titleCase('user-profile')).toBe('User Profile')
    expect(titleCase('user_profile')).toBe('User Profile')
  })

  it('normalizes text into underscore codes', () => {
    expect(parseCode(' Déjà Vu! 2026 ')).toBe('deja_vu_2026')
  })

  it('formats large numbers with Indonesian suffixes', () => {
    expect(formatLargeNumber(null)).toBe('-')
    expect(formatLargeNumber(999)).toBe('999')
    expect(formatLargeNumber(1_200)).toBe('1,2rb')
    expect(formatLargeNumber(1_200_000)).toBe('1,2jt')
    expect(formatLargeNumber(1_200_000_000)).toBe('1,2mil')
  })

  it('compares values by index with all supported modes', () => {
    const values = ['draft', 'review', 'approved']

    expect(indexCompare('moreThan', values, 'approved', 'review')).toBe(true)
    expect(indexCompare('lessThan', values, 'draft', 'review')).toBe(true)
    expect(indexCompare('moreThanOrEqual', values, 'review', 'review')).toBe(true)
    expect(indexCompare('lessThanOrEqual', values, 'review', 'review')).toBe(true)
    expect(indexCompare('moreThan', values, 'review', 'review')).toBe(false)
    expect(indexCompare('lessThan', values, 'unlisted', 'draft')).toBe(true)
  })

  it('returns the final file extension in lowercase or an empty string', () => {
    expect(getFileExtension('invoice')).toBe('')
    expect(getFileExtension('invoice.')).toBe('')
    expect(getFileExtension('invoice.final.PDF')).toBe('pdf')
  })

  it('reads valid browser storage values and treats invalid JSON as missing', () => {
    const key = 'utilities-storage-value'
    try {
      expect(storage.localStorage.get(key)).toBeUndefined()
      localStorage.setItem(key, '{"enabled":false}')
      expect(storage.localStorage.get(key)).toEqual({ enabled: false })
      localStorage.setItem(key, 'null')
      expect(storage.localStorage.get(key)).toBeNull()
      localStorage.setItem(key, '{broken')
      expect(storage.localStorage.get(key)).toBeUndefined()
    } finally {
      localStorage.removeItem(key)
    }
  })

  it('converts data URIs to blobs', () => {
    const blob = dataURItoBlob('data:text/plain;base64,aGVsbG8=')

    expect(blob.type).toBe('text/plain')
    expect(blob.size).toBe(5)
  })
})
