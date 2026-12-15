import { describe, expect, it } from 'vitest'
import { computeDocument, computeWithholding, divRound, formatQty, formatYen } from './calc'
import { emptyDoc, emptyItem } from './storage'
import type { DocState, LineItem } from './types'

function doc(items: Array<Partial<LineItem>>, over: Partial<DocState> = {}): DocState {
  return { ...emptyDoc(), items: items.map((i) => ({ ...emptyItem(), ...i })), ...over }
}

describe('divRound', () => {
  it('切り捨て・切り上げ・四捨五入', () => {
    expect(divRound(105, 100, 'floor')).toBe(1)
    expect(divRound(101, 100, 'ceil')).toBe(2)
    expect(divRound(150, 100, 'round')).toBe(2)
    expect(divRound(149, 100, 'round')).toBe(1)
    expect(divRound(200, 100, 'ceil')).toBe(2)
  })
  it('負数は絶対値に対して処理する（-0を返さない）', () => {
    expect(divRound(-150, 100, 'round')).toBe(-2)
    expect(divRound(-101, 100, 'floor')).toBe(-1)
    expect(Object.is(divRound(-1, 100, 'floor'), 0)).toBe(true)
  })
})

describe('computeDocument 税抜入力', () => {
  it('10%と8%を税率ごとに1回だけ端数処理する', () => {
    // 税率ごとの合計: 10%対象 = 333+333 = 666 → 税66.6 → 切捨て66、8%対象 = 101 → 8.08 → 8
    const c = computeDocument(
      doc([
        { name: 'A', qty: '1', unitPrice: '333', taxRate: '10' },
        { name: 'B', qty: '1', unitPrice: '333', taxRate: '10' },
        { name: 'C', qty: '1', unitPrice: '101', taxRate: '8' },
      ]),
    )
    expect(c.errors).toEqual([])
    expect(c.rates.map((r) => [r.rate, r.net, r.tax, r.gross])).toEqual([
      [10, 666, 66, 732],
      [8, 101, 8, 109],
    ])
    expect(c.grossTotal).toBe(841)
  })
  it('明細ごとに丸めた合計とは異なる（インボイス制度の端数処理規則）', () => {
    // 明細ごとに切捨てると 5+5=10、税率ごと1回なら 10.. 例: 55円x2 → 各5.5→5 (計10) vs 合計110→11
    const c = computeDocument(
      doc([
        { name: 'A', qty: '1', unitPrice: '55' },
        { name: 'B', qty: '1', unitPrice: '55' },
      ]),
    )
    expect(c.taxTotal).toBe(11)
  })
  it('端数処理の方式を切り替えられる', () => {
    const items = [{ name: 'A', qty: '1', unitPrice: '15' }] // 税1.5
    expect(computeDocument(doc(items, { rounding: 'floor' })).taxTotal).toBe(1)
    expect(computeDocument(doc(items, { rounding: 'round' })).taxTotal).toBe(2)
    expect(computeDocument(doc(items, { rounding: 'ceil' })).taxTotal).toBe(2)
  })
  it('小数の数量と全角数字・カンマ入力を扱える', () => {
    const c = computeDocument(doc([{ name: 'A', qty: '１．５', unitPrice: '１，０００' }]))
    expect(c.errors).toEqual([])
    expect(c.lines[0].amount).toBe(1500)
    expect(c.taxTotal).toBe(150)
  })
  it('非課税・対象外は税額0', () => {
    const c = computeDocument(doc([{ name: '立替', qty: '1', unitPrice: '1000', taxRate: '0' }]))
    expect(c.taxTotal).toBe(0)
    expect(c.grossTotal).toBe(1000)
  })
  it('マイナス単価（値引き）を扱える', () => {
    const c = computeDocument(
      doc([
        { name: 'A', qty: '1', unitPrice: '10000' },
        { name: '値引き', qty: '1', unitPrice: '-1000' },
      ]),
    )
    expect(c.netTotal).toBe(9000)
    expect(c.taxTotal).toBe(900)
  })
})

describe('computeDocument 税込入力', () => {
  it('税込合計から消費税を内税計算する', () => {
    const c = computeDocument(doc([{ name: 'A', qty: '1', unitPrice: '1100' }], { priceMode: 'inclusive' }))
    expect(c.rates[0]).toMatchObject({ net: 1000, tax: 100, gross: 1100 })
    const c8 = computeDocument(doc([{ name: 'A', qty: '1', unitPrice: '108', taxRate: '8' }], { priceMode: 'inclusive' }))
    expect(c8.rates[0]).toMatchObject({ net: 100, tax: 8, gross: 108 })
  })
  it('内税の端数も税率ごとに1回', () => {
    // 税込 1000: 税= 1000*10/110 = 90.909 → 切捨て90
    const c = computeDocument(doc([{ name: 'A', qty: '1', unitPrice: '1000' }], { priceMode: 'inclusive' }))
    expect(c.taxTotal).toBe(90)
    expect(c.grossTotal).toBe(1000)
  })
})

describe('源泉徴収', () => {
  it('100万円以下は10.21%、超過分は20.42%（1円未満切捨て）', () => {
    expect(computeWithholding(100000)).toBe(10210)
    expect(computeWithholding(1000000)).toBe(102100)
    expect(computeWithholding(1500000)).toBe(204200) // 102100 + 500000*20.42%
    expect(computeWithholding(12345)).toBe(1260) // 1260.4245 → 1260
    expect(computeWithholding(0)).toBe(0)
    expect(computeWithholding(-100)).toBe(0)
  })
  it('請求額＝税込合計−源泉徴収（税抜金額が基準）', () => {
    const c = computeDocument(doc([{ name: 'デザイン', qty: '1', unitPrice: '100000' }], { withholding: true }))
    expect(c.grossTotal).toBe(110000)
    expect(c.withholding).toBe(10210)
    expect(c.payable).toBe(99790)
  })
})

describe('入力エラー', () => {
  it('不正な数量・単価・巨大値を検出する', () => {
    expect(computeDocument(doc([{ name: 'A', qty: 'abc', unitPrice: '100' }])).errors.length).toBe(1)
    expect(computeDocument(doc([{ name: 'A', qty: '1', unitPrice: '12.5' }])).errors.length).toBe(1)
    expect(computeDocument(doc([{ name: 'A', qty: '1.234', unitPrice: '100' }])).errors.length).toBe(1)
    expect(computeDocument(doc([{ name: 'A', qty: '1', unitPrice: '999999999999' }])).errors.length).toBe(1)
    expect(computeDocument(doc([{ name: '', qty: '1', unitPrice: '100' }])).errors.length).toBe(1)
  })
  it('完全な空行は無視する', () => {
    const c = computeDocument(doc([{ name: '', qty: '', unitPrice: '' }, { name: 'A', qty: '2', unitPrice: '500' }]))
    expect(c.errors).toEqual([])
    expect(c.lines.length).toBe(1)
  })
  it('合計が大きすぎる場合はエラー', () => {
    const items = Array.from({ length: 20 }, () => ({ name: 'X', qty: '99999', unitPrice: '100000000' }))
    expect(computeDocument(doc(items)).errors.some((e) => e.includes('大きすぎます'))).toBe(true)
  })
})

describe('表示用フォーマット', () => {
  it('金額と数量', () => {
    expect(formatYen(1234567)).toBe('¥1,234,567')
    expect(formatYen(-500)).toBe('-¥500')
    expect(formatQty(150)).toBe('1.5')
    expect(formatQty(205)).toBe('2.05')
    expect(formatQty(300)).toBe('3')
  })
})
