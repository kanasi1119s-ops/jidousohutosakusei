import { describe, expect, it } from 'vitest'
import { computeTotals, isValidRegNo, parseNumber, taxFor } from './calc'
import { buildItemsCsv } from './csv'
import { emptyInvoice, validateInvoice } from './model'

describe('tax', () => {
  it('端数処理は税率ごとに1回', () => {
    const t = computeTotals(
      [
        { name: 'a', qty: 1, unitPrice: 105, rate: 10 },
        { name: 'b', qty: 1, unitPrice: 105, rate: 10 },
        { name: 'c', qty: 1, unitPrice: 99, rate: 8 },
      ],
      'floor',
    )
    expect(t.byRate).toEqual([
      { rate: 10, subtotal: 210, tax: 21 },
      { rate: 8, subtotal: 99, tax: 7 },
    ])
    expect(t.total).toBe(210 + 21 + 99 + 7)
  })
  it('切り捨て/四捨五入/切り上げ', () => {
    expect(taxFor(105, 10, 'floor')).toBe(10)
    expect(taxFor(105, 10, 'round')).toBe(11)
    expect(taxFor(101, 10, 'ceil')).toBe(11)
  })
  it('小数数量は円に丸める', () => {
    const t = computeTotals([{ name: 'x', qty: 0.5, unitPrice: 333, rate: 10 }], 'floor')
    expect(t.subtotal).toBe(167)
  })
  it('空の明細は0円', () => {
    expect(computeTotals([], 'floor').total).toBe(0)
  })
})

describe('input', () => {
  it('全角数字とカンマを解釈する', () => {
    expect(parseNumber('１,２３４')).toBe(1234)
    expect(parseNumber('abc')).toBeNaN()
    expect(parseNumber('')).toBeNaN()
  })
  it('登録番号の形式', () => {
    expect(isValidRegNo('T1234567890123')).toBe(true)
    expect(isValidRegNo('Ｔ１２３４５６７８９０１２３')).toBe(true)
    expect(isValidRegNo('1234567890123')).toBe(false)
    expect(isValidRegNo('T123')).toBe(false)
  })
})

describe('model/csv', () => {
  it('不正なJSONを拒否する', () => {
    expect(() => validateInvoice({})).toThrow()
    expect(() => validateInvoice(null)).toThrow()
  })
  it('往復できる', () => {
    const inv = emptyInvoice('2026-12-10')
    inv.clientName = '株式会社テスト'
    expect(validateInvoice(JSON.parse(JSON.stringify(inv)))).toEqual(inv)
  })
  it('CSVはBOM付きで数式を無効化する', () => {
    const inv = emptyInvoice('2026-12-10')
    inv.items[0].name = '=SUM(A1)'
    const csv = buildItemsCsv(inv)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain("'=SUM(A1)")
  })
})
