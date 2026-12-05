import { describe, expect, it } from 'vitest'
import { calcTotals, calcWithholding, divRound, emptyInvoice, isValidRegistrationNumber, parseNumber, validateInvoice, type Invoice } from './invoice'
import { buildInvoiceCsv, safeFileName } from './csv'
import { parseAppData } from './storage'

const base = (over: Partial<Invoice>): Invoice => ({ ...emptyInvoice('2026-12-01'), ...over })

describe('parseNumber', () => {
  it('全角数字・カンマ・円記号を処理する', () => {
    expect(parseNumber('１，２３４')).toBe(1234)
    expect(parseNumber('¥5,000円')).toBe(5000)
    expect(parseNumber('2.5')).toBe(2.5)
  })
  it('不正な値はNaN', () => {
    expect(parseNumber('')).toBeNaN()
    expect(parseNumber('abc')).toBeNaN()
    expect(parseNumber('1e5')).toBeNaN()
  })
})

describe('divRound', () => {
  it('切り捨て・四捨五入・切り上げ', () => {
    expect(divRound(5, 2, 'floor')).toBe(2)
    expect(divRound(5, 2, 'round')).toBe(3)
    expect(divRound(5, 2, 'ceil')).toBe(3)
    expect(divRound(4, 2, 'ceil')).toBe(2)
  })
})

describe('calcTotals', () => {
  it('税率ごとに1回だけ端数処理する（税抜入力）', () => {
    const inv = base({
      items: [
        { name: 'a', qty: 1, unitPriceYen: 333, taxRate: 10 },
        { name: 'b', qty: 1, unitPriceYen: 333, taxRate: 10 },
        { name: 'c', qty: 1, unitPriceYen: 333, taxRate: 10 },
      ],
    })
    const t = calcTotals(inv)
    // 999 * 10% = 99.9 → 切り捨て99（行ごとなら33*3=99、四捨五入なら100）
    expect(t.byRate[0]).toMatchObject({ netYen: 999, taxYen: 99, grossYen: 1098 })
  })
  it('10%と8%を区分する', () => {
    const t = calcTotals(base({ items: [
      { name: 'a', qty: 2, unitPriceYen: 1000, taxRate: 10 },
      { name: 'b', qty: 1, unitPriceYen: 500, taxRate: 8 },
    ] }))
    expect(t.byRate.map((r) => [r.rate, r.taxYen])).toEqual([[10, 200], [8, 40]])
    expect(t.grossYen).toBe(2740)
  })
  it('税込入力では内税を逆算する', () => {
    const t = calcTotals(base({ priceMode: 'inclusive', items: [{ name: 'a', qty: 1, unitPriceYen: 1100, taxRate: 10 }] }))
    expect(t.byRate[0]).toMatchObject({ netYen: 1000, taxYen: 100, grossYen: 1100 })
  })
  it('非課税は税額0', () => {
    const t = calcTotals(base({ items: [{ name: 'a', qty: 1, unitPriceYen: 1234, taxRate: 0 }] }))
    expect(t.taxYen).toBe(0)
    expect(t.grossYen).toBe(1234)
  })
  it('小数数量でも浮動小数誤差が出ない', () => {
    const t = calcTotals(base({ rounding: 'round', items: [{ name: 'a', qty: 1.1, unitPriceYen: 1000, taxRate: 10 }] }))
    expect(t.lines[0]).toBe(1100)
  })
  it('空欄・不正値の明細は0円扱いでNaNにならない', () => {
    const t = calcTotals(base({ items: [{ name: 'a', qty: NaN, unitPriceYen: 100, taxRate: 10 }, { name: 'b', qty: 1, unitPriceYen: NaN, taxRate: 10 }] }))
    expect(t.grossYen).toBe(0)
    expect(Number.isNaN(t.payableYen)).toBe(false)
  })
  it('源泉徴収を差し引く', () => {
    const t = calcTotals(base({ withholding: true, items: [{ name: 'a', qty: 1, unitPriceYen: 100000, taxRate: 10 }] }))
    expect(t.withholdingYen).toBe(10210)
    expect(t.payableYen).toBe(110000 - 10210)
  })
})

describe('calcWithholding', () => {
  it('100万円以下は10.21%、超過分は20.42%', () => {
    expect(calcWithholding(1_000_000)).toBe(102_100)
    expect(calcWithholding(2_000_000)).toBe(102_100 + 204_200)
    expect(calcWithholding(0)).toBe(0)
  })
})

describe('validate', () => {
  it('登録番号の形式', () => {
    expect(isValidRegistrationNumber('T1234567890123')).toBe(true)
    expect(isValidRegistrationNumber('Ｔ１２３４５６７８９０１２３')).toBe(true)
    expect(isValidRegistrationNumber('T123')).toBe(false)
  })
  it('空の請求書はエラーになる', () => {
    expect(validateInvoice(emptyInvoice('2026-12-01')).length).toBeGreaterThan(0)
  })
  it('単価が小数・負数・巨大はエラー', () => {
    const mk = (p: number) => base({ clientName: 'x', issuer: { ...emptyInvoice('').issuer, name: 'me' }, items: [{ name: 'a', qty: 1, unitPriceYen: p, taxRate: 10 }] })
    expect(validateInvoice(mk(100))).toEqual([])
    expect(validateInvoice(mk(1.5)).length).toBe(1)
    expect(validateInvoice(mk(-1)).length).toBe(1)
    expect(validateInvoice(mk(NaN)).length).toBe(1)
    expect(validateInvoice(mk(1e12)).length).toBe(1)
  })
})

describe('csv', () => {
  it('BOM付きで日本語・数式インジェクション対策が効く', () => {
    const csv = buildInvoiceCsv(base({ clientName: '=cmd', items: [{ name: '制作費, 一式', qty: 1, unitPriceYen: 1000, taxRate: 10 }] }))
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('"制作費, 一式"')
    expect(csv).toContain("'=cmd")
  })
  it('ファイル名は英数字のみ', () => {
    expect(safeFileName('請求書 2026/001', 'csv', '2026-12-01')).toBe('invoice-2026-001-2026-12-01.csv')
    expect(safeFileName('請求書', 'csv', '2026-12-01')).toBe('invoice-draft-2026-12-01.csv')
  })
})

describe('storage', () => {
  it('BOM付きJSONも読める・不正形式は拒否', () => {
    const inv = base({ clientName: '株式会社テスト' })
    const text = '﻿' + JSON.stringify({ version: 1, current: inv, saved: [inv] })
    const d = parseAppData(text)
    expect(d.current.clientName).toBe('株式会社テスト')
    expect(d.saved).toHaveLength(1)
    expect(() => parseAppData('not json')).toThrow()
    expect(() => parseAppData('{"current":{"items":"x"}}')).toThrow()
  })
})
