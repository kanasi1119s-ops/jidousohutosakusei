import { describe, expect, it } from 'vitest'
import { calcTotals, formatYen, lineAmount, withholdingTax } from './calc'
import type { LineItem } from './types'

const item = (unitPrice: number, qty = 1, taxRate: 10 | 8 | 0 = 10): LineItem => ({ name: 'x', qty, unit: '式', unitPrice, taxRate })

describe('calcTotals', () => {
  it('10%と8%を税率ごとに集計する', () => {
    const t = calcTotals({ items: [item(1000), item(500, 2, 8), item(300, 1, 0)], rounding: 'floor', withholding: false })
    expect(t.byRate[0]).toEqual({ rate: 10, subtotal: 1000, tax: 100 })
    expect(t.byRate[1]).toEqual({ rate: 8, subtotal: 1000, tax: 80 })
    expect(t.byRate[2]).toEqual({ rate: 0, subtotal: 300, tax: 0 })
    expect(t.total).toBe(2300 + 180)
  })
  it('端数処理は税率ごとに1回（行ごとに丸めない）', () => {
    // 各行 105円 ×3 → 行ごと切捨てなら 10 ×3 = 30、合計後なら floor(31.5)=31
    const t = calcTotals({ items: [item(105), item(105), item(105)], rounding: 'floor', withholding: false })
    expect(t.tax).toBe(31)
    expect(calcTotals({ items: [item(105), item(105), item(105)], rounding: 'round', withholding: false }).tax).toBe(32)
    expect(calcTotals({ items: [item(101)], rounding: 'ceil', withholding: false }).tax).toBe(11)
  })
  it('源泉徴収は税抜合計に対して計算し、円未満切り捨て', () => {
    expect(withholdingTax(100000)).toBe(10210)
    expect(withholdingTax(1_000_000)).toBe(102100)
    expect(withholdingTax(1_500_000)).toBe(102100 + 102100)
    expect(withholdingTax(12345)).toBe(Math.floor(12345 * 0.1021))
    expect(withholdingTax(0)).toBe(0)
    const t = calcTotals({ items: [item(100000)], rounding: 'floor', withholding: true })
    expect(t.payable).toBe(110000 - 10210)
  })
  it('小数の数量と浮動小数点誤差', () => {
    expect(lineAmount({ qty: 0.1 + 0.2, unitPrice: 1000 })).toBe(300)
    expect(lineAmount({ qty: 1.5, unitPrice: 333 })).toBe(500)
    expect(lineAmount({ qty: NaN, unitPrice: 100 })).toBe(0)
  })
  it('空の明細は0円', () => {
    const t = calcTotals({ items: [], rounding: 'floor', withholding: true })
    expect(t.total).toBe(0)
    expect(t.withholdingTax).toBe(0)
  })
  it('formatYen', () => {
    expect(formatYen(1234567)).toBe('¥1,234,567')
    expect(formatYen(-50)).toBe('-¥50')
  })
})
