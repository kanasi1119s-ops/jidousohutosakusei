import { describe, expect, it } from 'vitest'
import {
  calcTotals, isValidRegistrationNo, lineAmount, normalizeNumericText, parseNumber,
  roundDiv, validateInvoice, withholdingTax,
} from './calc'
import { buildInvoiceCsv, safeFileName } from './csv'
import { buildExportBlob, newInvoice, parseImport, sanitizeInvoice } from './storage'
import type { LineItem } from './types'

const item = (unitPrice: number, taxRate: 10 | 8 | 0 = 10, quantity = 1): LineItem => ({
  description: 'x', quantity, unitPrice, taxRate,
})

const readBlob = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsText(b, 'utf-8')
  })

describe('数値の正規化', () => {
  it('全角数字・カンマ・円記号を吸収する', () => {
    expect(normalizeNumericText('１，２３４円')).toBe('1234')
    expect(parseNumber('１２．５')).toBe(12.5)
    expect(parseNumber('abc')).toBeNull()
    expect(parseNumber('')).toBeNull()
  })
})

describe('端数処理', () => {
  it('roundDiv', () => {
    expect(roundDiv(5, 2, 'floor')).toBe(2)
    expect(roundDiv(5, 2, 'round')).toBe(3)
    expect(roundDiv(5, 2, 'ceil')).toBe(3)
    expect(roundDiv(4, 2, 'ceil')).toBe(2)
  })
  it('小数数量でも浮動小数点誤差が出ない', () => {
    expect(lineAmount(item(100, 10, 0.1 + 0.2), 'floor')).toBe(30)
    expect(lineAmount(item(1000, 10, 1.5), 'floor')).toBe(1500)
  })
})

describe('合計計算（税率ごとに1回だけ端数処理）', () => {
  it('税抜入力: 10%と8%の混在', () => {
    const t = calcTotals([item(1001), item(1001), item(999, 8)], 'exclusive', 'floor', false)
    expect(t.byRate[0]).toMatchObject({ rate: 10, subtotal: 2002, tax: 200, total: 2202 })
    expect(t.byRate[1]).toMatchObject({ rate: 8, subtotal: 999, tax: 79, total: 1078 })
    expect(t.total).toBe(3280)
  })
  it('明細ごとに丸めると差が出るケースでも合計に対して1回のみ丸める', () => {
    const t = calcTotals([item(15), item(15), item(15)], 'exclusive', 'floor', false)
    expect(t.tax).toBe(4) // 45*10% = 4.5 → 4（明細ごとだと 1*3=3）
  })
  it('税込入力', () => {
    const t = calcTotals([item(1100), item(1080, 8)], 'inclusive', 'floor', false)
    expect(t.byRate[0]).toMatchObject({ subtotal: 1000, tax: 100, total: 1100 })
    expect(t.byRate[1]).toMatchObject({ subtotal: 1000, tax: 80, total: 1080 })
  })
  it('四捨五入・切り上げ', () => {
    expect(calcTotals([item(15)], 'exclusive', 'round', false).tax).toBe(2)
    expect(calcTotals([item(11)], 'exclusive', 'ceil', false).tax).toBe(2)
    expect(calcTotals([item(11)], 'exclusive', 'floor', false).tax).toBe(1)
  })
  it('非課税(0%)は税額0', () => {
    expect(calcTotals([item(5000, 0)], 'exclusive', 'floor', false).total).toBe(5000)
  })
  it('明細なしは全て0', () => {
    expect(calcTotals([], 'exclusive', 'floor', true).payable).toBe(0)
  })
})

describe('源泉徴収', () => {
  it('100万円以下は10.21%', () => expect(withholdingTax(100000)).toBe(10210))
  it('100万円超は超過分20.42%', () => expect(withholdingTax(1_500_000)).toBe(102100 + 102100))
  it('0以下は0', () => expect(withholdingTax(0)).toBe(0))
  it('請求金額は税込合計から源泉を引く（税抜報酬が対象）', () => {
    const t = calcTotals([item(100000)], 'exclusive', 'floor', true)
    expect(t.withholding).toBe(10210)
    expect(t.payable).toBe(110000 - 10210)
  })
})

describe('登録番号', () => {
  it('形式検証', () => {
    expect(isValidRegistrationNo('T1234567890123')).toBe(true)
    expect(isValidRegistrationNo('Ｔ１２３４－５６７８９０１２３')).toBe(true) // 全角・ハイフンを吸収
    expect(isValidRegistrationNo('T123456789012')).toBe(false) // 12桁
    expect(isValidRegistrationNo('Ｔ１２３４５６７８９０１２３')).toBe(true)
    expect(isValidRegistrationNo('t1234567890123')).toBe(true)
    expect(isValidRegistrationNo('1234567890123')).toBe(false)
  })
})

describe('検証・CSV・入出力', () => {
  const base = () => {
    const inv = newInvoice({ name: '山田商店', address: '', registrationNo: 'T1234567890123', contact: '', bank: '' }, '2026-12-13', 'A-1')
    inv.clientName = '株式会社テスト'
    inv.items = [{ description: 'デザイン制作', quantity: 1, unitPrice: 10000, taxRate: 10 }]
    return inv
  }
  it('正常な請求書はエラーなし', () => expect(validateInvoice(base())).toEqual([]))
  it('必須項目の欠落を検出', () => {
    const inv = base()
    inv.clientName = ''
    inv.items[0].quantity = 0
    expect(validateInvoice(inv).length).toBe(2)
  })
  it('CSVはBOM付きUTF-8で日本語を含む', () => {
    const csv = buildInvoiceCsv(base())
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('デザイン制作')
  })
  it('CSVインジェクションを無害化', () => {
    const inv = base()
    inv.items[0].description = '=1+1'
    expect(buildInvoiceCsv(inv)).toContain("'=1+1")
  })
  it('ファイル名は英数字のみ', () => {
    expect(safeFileName('請求/2026-12', 'csv', '2026-12-13')).toBe('invoice-2026-12-2026-12-13.csv')
    expect(safeFileName('請求', 'csv', '2026-12-13')).toBe('invoice-invoice-2026-12-13.csv')
  })
  it('JSONエクスポート→インポートの往復', async () => {
    const inv = base()
    const blob = buildExportBlob({ issuer: inv.issuer, invoices: [inv], draft: null })
    const parsed = parseImport(await readBlob(blob))
    expect(parsed.invoices[0]).toEqual(inv)
  })
  it('不正なインポートは例外', () => {
    expect(() => parseImport('{')).toThrow()
    expect(() => parseImport('{"app":"other"}')).toThrow()
    expect(() => sanitizeInvoice({ items: [{ quantity: 'a', unitPrice: 1 }] })).toThrow()
  })
})
