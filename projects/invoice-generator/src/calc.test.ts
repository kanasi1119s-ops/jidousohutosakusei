import { describe, expect, it } from 'vitest'
import {
  computeTotals,
  isValidRegistrationNumber,
  normalizeRegistrationNumber,
  parseNumberInput,
  roundDiv,
  type InvoiceItem,
} from './calc'

const item = (q: number, p: number, r: 10 | 8): InvoiceItem => ({ description: 'x', quantity: q, unitPriceYen: p, taxRate: r })

describe('roundDiv', () => {
  it('切り捨て・四捨五入・切り上げ', () => {
    expect(roundDiv(105, 10, 'floor')).toBe(10)
    expect(roundDiv(105, 10, 'round')).toBe(11)
    expect(roundDiv(101, 10, 'ceil')).toBe(11)
    expect(roundDiv(100, 10, 'ceil')).toBe(10)
  })
})

describe('computeTotals', () => {
  it('税率ごとに1回だけ端数処理する（税抜）', () => {
    // 10%対象: 333+333+333=999 → 税99.9 → 切り捨て99。行ごとに処理すると33*3=99で同じだが 8%で差が出る
    const t = computeTotals([item(1, 333, 10), item(1, 333, 10), item(1, 333, 10)], 'exclusive', 'floor')
    expect(t.byRate).toHaveLength(1)
    expect(t.byRate[0]).toEqual({ rate: 10, subtotalYen: 999, taxYen: 99, totalYen: 1098 })
  })
  it('10%と8%の混在', () => {
    const t = computeTotals([item(2, 1000, 10), item(3, 108, 8)], 'exclusive', 'floor')
    expect(t.byRate.map((r) => r.rate)).toEqual([10, 8])
    expect(t.byRate[0].taxYen).toBe(200)
    expect(t.byRate[1]).toEqual({ rate: 8, subtotalYen: 324, taxYen: 25, totalYen: 349 })
    expect(t.totalYen).toBe(2200 + 349)
  })
  it('税込入力: 税額は税込額から内税計算', () => {
    const t = computeTotals([item(1, 1100, 10), item(1, 540, 8)], 'inclusive', 'floor')
    expect(t.byRate[0]).toEqual({ rate: 10, subtotalYen: 1000, taxYen: 100, totalYen: 1100 })
    expect(t.byRate[1]).toEqual({ rate: 8, subtotalYen: 500, taxYen: 40, totalYen: 540 })
  })
  it('端数処理モードで結果が変わる', () => {
    const items = [item(1, 105, 10)]
    expect(computeTotals(items, 'exclusive', 'floor').taxYen).toBe(10)
    expect(computeTotals(items, 'exclusive', 'round').taxYen).toBe(11)
    expect(computeTotals(items, 'exclusive', 'ceil').taxYen).toBe(11)
  })
  it('小数の数量でも浮動小数点誤差が出ない', () => {
    const t = computeTotals([item(1.1, 100, 10)], 'exclusive', 'floor')
    expect(t.lineAmounts[0]).toBe(110)
  })
  it('空の明細は合計0', () => {
    const t = computeTotals([], 'exclusive', 'floor')
    expect(t.totalYen).toBe(0)
    expect(t.byRate).toEqual([])
  })
  it('値引き（負の単価）を扱える', () => {
    const t = computeTotals([item(1, 1000, 10), item(1, -100, 10)], 'exclusive', 'floor')
    expect(t.subtotalYen).toBe(900)
    expect(t.taxYen).toBe(90)
  })
})

describe('入力の正規化', () => {
  it('全角数字・カンマを数値化する', () => {
    expect(parseNumberInput('１，２３４')).toBe(1234)
    expect(parseNumberInput('１２．５')).toBe(12.5)
    expect(parseNumberInput('－５００')).toBe(-500)
    expect(parseNumberInput('abc')).toBeNaN()
    expect(parseNumberInput('')).toBeNaN()
  })
  it('登録番号の書式検証と正規化', () => {
    expect(isValidRegistrationNumber('T1234567890123')).toBe(true)
    expect(isValidRegistrationNumber('Ｔ１２３４５６７８９０１２３')).toBe(true)
    expect(isValidRegistrationNumber('t-1234-5678-90123')).toBe(true)
    expect(isValidRegistrationNumber('T123456789012')).toBe(false)
    expect(isValidRegistrationNumber('1234567890123')).toBe(false)
    expect(normalizeRegistrationNumber(' Ｔ1234567890123 ')).toBe('T1234567890123')
  })
})
