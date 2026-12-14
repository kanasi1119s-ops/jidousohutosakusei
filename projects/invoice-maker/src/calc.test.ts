import { describe, expect, it } from 'vitest'
import { computeTotals, divideRound, normalizeRegistrationNumber, parseNumberLoose, validateInvoice, emptyInvoice, lineAmount } from './calc'
import { buildInvoiceCsv, safeFileName } from './csv'
import { parseInvoiceJsonText, sanitizeInvoice } from './storage'

describe('divideRound', () => {
  it('floor/round/ceil', () => {
    expect(divideRound(1005, 100, 'floor')).toBe(10)
    expect(divideRound(1050, 100, 'round')).toBe(11)
    expect(divideRound(1049, 100, 'round')).toBe(10)
    expect(divideRound(1001, 100, 'ceil')).toBe(11)
    expect(divideRound(1000, 100, 'ceil')).toBe(10)
  })
})

describe('computeTotals', () => {
  it('税抜: 税率ごとに合計してから1回だけ端数処理する（明細ごとではない）', () => {
    const t = computeTotals({
      priceMode: 'exclusive',
      rounding: 'floor',
      items: [
        { name: 'a', quantity: 1, unitPrice: 105, rate: 10 },
        { name: 'b', quantity: 1, unitPrice: 105, rate: 10 },
      ],
    })
    // 明細ごと切捨て: 10+10=20 / 合計後: 210*0.1=21
    expect(t.byRate[0]).toEqual({ rate: 10, subtotal: 210, tax: 21 })
    expect(t.grandTotal).toBe(231)
  })
  it('税込: 税込合計から内税を算出', () => {
    const t = computeTotals({ priceMode: 'inclusive', rounding: 'floor', items: [{ name: 'a', quantity: 1, unitPrice: 1100, rate: 10 }] })
    expect(t.taxTotal).toBe(100)
    expect(t.netTotal).toBe(1000)
    expect(t.grandTotal).toBe(1100)
  })
  it('10%と8%の混在', () => {
    const t = computeTotals({
      priceMode: 'exclusive',
      rounding: 'round',
      items: [
        { name: 'a', quantity: 3, unitPrice: 333, rate: 10 },
        { name: 'b', quantity: 2, unitPrice: 199, rate: 8 },
        { name: 'c', quantity: 1, unitPrice: 500, rate: 0 },
      ],
    })
    expect(t.byRate.map((r) => [r.rate, r.subtotal, r.tax])).toEqual([[10, 999, 100], [8, 398, 32], [0, 500, 0]])
    expect(t.grandTotal).toBe(999 + 100 + 398 + 32 + 500)
  })
  it('小数の数量でも浮動小数点誤差が出ない', () => {
    expect(lineAmount({ name: '', quantity: 0.1, unitPrice: 30, rate: 10 })).toBe(3)
    expect(lineAmount({ name: '', quantity: 1.1, unitPrice: 1000, rate: 10 })).toBe(1100)
  })
})

describe('入力の正規化・検証', () => {
  it('全角数字', () => {
    expect(parseNumberLoose('１,２３４')).toBe(1234)
    expect(parseNumberLoose('')).toBeNaN()
    expect(parseNumberLoose('abc')).toBeNaN()
  })
  it('登録番号', () => {
    expect(normalizeRegistrationNumber('Ｔ１２３４５６７８９０１２３')).toBe('T1234567890123')
    expect(normalizeRegistrationNumber('t-1234567890123')).toBe('T1234567890123')
    expect(normalizeRegistrationNumber('')).toBe('')
    expect(normalizeRegistrationNumber('T123')).toBeNull()
  })
  it('必須項目の検証', () => {
    expect(validateInvoice(emptyInvoice('2026-12-14')).length).toBeGreaterThan(2)
  })
})

describe('CSV / JSON', () => {
  const inv = { ...emptyInvoice('2026-12-14'), issuerName: '山田商店', clientName: '=cmd株式会社', invoiceNumber: '請求-001', items: [{ name: '制作費, 一式', quantity: 1, unitPrice: 1000, rate: 10 as const }] }
  it('BOM付きUTF-8・日本語・CSVインジェクション対策', () => {
    const csv = buildInvoiceCsv(inv)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('山田商店')
    expect(csv).toContain("'=cmd株式会社")
    expect(csv).toContain('"制作費, 一式"')
  })
  it('ファイル名は英数字のみ', () => {
    expect(safeFileName('請求-001', '2026-12-14', 'csv')).toBe('invoice-001-2026-12-14.csv')
    expect(safeFileName('請求', '', 'json')).toBe('invoice-undated.json')
  })
  it('インポートの検証とBOM除去', () => {
    const r = parseInvoiceJsonText('﻿' + JSON.stringify({ issuerName: '日本語', items: [{ name: 'x', quantity: 2, unitPrice: 10.7, rate: 99 }] }), '2026-12-14')
    expect(r.issuerName).toBe('日本語')
    expect(r.items[0]).toEqual({ name: 'x', quantity: 2, unitPrice: 10, rate: 10 })
    expect(() => parseInvoiceJsonText('not json', '2026-12-14')).toThrow()
    expect(() => sanitizeInvoice(null, '2026-12-14')).toThrow()
  })
})
