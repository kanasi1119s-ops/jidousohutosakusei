import { describe, expect, it } from 'vitest'
import { calculate, divRound, lineAmount, roundNumber, withholdingTaxOn, type LineItem } from './calc'

const item = (taxRate: 10 | 8 | 0, quantity: number, unitPrice: number): LineItem => ({
  id: Math.random().toString(),
  name: 'x',
  quantity,
  unitPrice,
  taxRate,
})

describe('端数処理', () => {
  it('divRound は切り捨て・四捨五入・切り上げ', () => {
    expect(divRound(10, 3, 'floor')).toBe(3)
    expect(divRound(10, 3, 'ceil')).toBe(4)
    expect(divRound(5, 2, 'round')).toBe(3)
    expect(divRound(4, 3, 'round')).toBe(1)
    expect(divRound(-5, 2, 'round')).toBe(-3)
  })
  it('浮動小数の誤差を吸収する（1.1×100=110）', () => {
    expect(roundNumber(1.1 * 100, 'floor')).toBe(110)
    expect(roundNumber(0.1 * 3 * 10, 'floor')).toBe(3)
  })
})

describe('calculate', () => {
  it('税抜入力: 税率ごとに1回だけ端数処理する', () => {
    // 10%対象: 333+333+333=999 → 99.9 → 切り捨て99（行ごとに処理すると 33*3=99 と同じだが 8% で差が出る）
    const r = calculate({
      items: [item(10, 1, 333), item(10, 1, 333), item(10, 1, 333), item(8, 1, 111), item(8, 1, 111)],
      priceMode: 'exclusive',
      rounding: 'floor',
      withholding: false,
    })
    const g10 = r.groups.find((g) => g.taxRate === 10)!
    const g8 = r.groups.find((g) => g.taxRate === 8)!
    expect(g10.taxableAmount).toBe(999)
    expect(g10.taxAmount).toBe(99)
    expect(g8.taxableAmount).toBe(222)
    expect(g8.taxAmount).toBe(17) // 17.76 → 17（行ごとなら 8+8=16 になる）
    expect(r.total).toBe(999 + 99 + 222 + 17)
  })
  it('税込入力: 税込合計から税額を逆算する', () => {
    const r = calculate({
      items: [item(10, 1, 1100), item(8, 1, 540)],
      priceMode: 'inclusive',
      rounding: 'floor',
      withholding: false,
    })
    expect(r.groups[0]).toMatchObject({ taxRate: 10, taxableAmount: 1000, taxAmount: 100, inclusiveAmount: 1100 })
    expect(r.groups[1]).toMatchObject({ taxRate: 8, taxableAmount: 500, taxAmount: 40, inclusiveAmount: 540 })
    expect(r.total).toBe(1640)
  })
  it('非課税は税額0', () => {
    const r = calculate({ items: [item(0, 2, 500)], priceMode: 'exclusive', rounding: 'floor', withholding: false })
    expect(r.taxTotal).toBe(0)
    expect(r.total).toBe(1000)
  })
  it('値引き（負の単価）を扱える', () => {
    const r = calculate({
      items: [item(10, 1, 10000), item(10, 1, -1000)],
      priceMode: 'exclusive',
      rounding: 'floor',
      withholding: false,
    })
    expect(r.subtotalExcl).toBe(9000)
    expect(r.taxTotal).toBe(900)
  })
  it('明細が空でも落ちない', () => {
    const r = calculate({ items: [], priceMode: 'exclusive', rounding: 'floor', withholding: true })
    expect(r.total).toBe(0)
    expect(r.billedAmount).toBe(0)
  })
  it('NaN/Infinity の数量・単価は0として扱う', () => {
    expect(lineAmount({ ...item(10, NaN, 100) }, 'floor')).toBe(0)
    expect(lineAmount({ ...item(10, 1, Infinity) }, 'floor')).toBe(0)
  })
})

describe('源泉徴収', () => {
  it('100万円以下は10.21%（切り捨て）', () => {
    expect(withholdingTaxOn(100000)).toBe(10210)
    expect(withholdingTaxOn(12345)).toBe(1260) // 1260.4245
    expect(withholdingTaxOn(1_000_000)).toBe(102100)
  })
  it('100万円超の部分は20.42%', () => {
    expect(withholdingTaxOn(1_500_000)).toBe(102100 + 102100)
  })
  it('請求額 = 税込合計 - 源泉徴収税額（税抜小計が基準）', () => {
    const r = calculate({ items: [item(10, 1, 100000)], priceMode: 'exclusive', rounding: 'floor', withholding: true })
    expect(r.withholdingTax).toBe(10210)
    expect(r.billedAmount).toBe(110000 - 10210)
  })
})
