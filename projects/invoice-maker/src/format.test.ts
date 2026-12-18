import { describe, expect, it } from 'vitest'
import { endOfNextMonthIso, escapeHtml, formatDateJa, formatYen, normalizeRegistrationNumber, parseNumber } from './format'

describe('parseNumber', () => {
  it('全角数字・カンマ・円記号を扱う', () => {
    expect(parseNumber('１２，３４５')).toBe(12345)
    expect(parseNumber('１２３４円')).toBe(1234)
    expect(parseNumber('１．５')).toBe(1.5)
    expect(parseNumber('－１００')).toBe(-100)
  })
  it('不正な入力は NaN', () => {
    expect(parseNumber('')).toBeNaN()
    expect(parseNumber('abc')).toBeNaN()
    expect(parseNumber('1e5')).toBeNaN()
    expect(parseNumber('1-2')).toBeNaN()
  })
})

describe('登録番号', () => {
  it('T+13桁に正規化する（全角・ハイフン・小文字を許容）', () => {
    expect(normalizeRegistrationNumber('t1234567890123')).toBe('T1234567890123')
    expect(normalizeRegistrationNumber('Ｔ１２３４５６７８９０１２３')).toBe('T1234567890123')
    expect(normalizeRegistrationNumber('T-1234-5678-90123')).toBe('T1234567890123')
  })
  it('桁数違い・Tなしは null', () => {
    expect(normalizeRegistrationNumber('T123')).toBeNull()
    expect(normalizeRegistrationNumber('1234567890123')).toBeNull()
  })
})

describe('その他', () => {
  it('formatYen / formatDateJa', () => {
    expect(formatYen(1234567)).toBe('¥1,234,567')
    expect(formatYen(-500)).toBe('-¥500')
    expect(formatDateJa('2026-12-18')).toBe('2026年12月18日')
    expect(formatDateJa('')).toBe('')
  })
  it('翌月末日', () => {
    expect(endOfNextMonthIso('2026-12-18')).toBe('2027-01-31')
    expect(endOfNextMonthIso('2027-01-31')).toBe('2027-02-28')
    expect(endOfNextMonthIso('2028-01-15')).toBe('2028-02-29')
  })
  it('escapeHtml', () => {
    expect(escapeHtml('<img src=x onerror="a">&\'')).toBe('&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;')
  })
})
