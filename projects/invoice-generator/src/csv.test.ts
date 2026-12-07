import { describe, expect, it } from 'vitest'
import { buildInvoiceCsv, buildInvoiceListCsv, escapeCsvField, safeFileStem } from './csv'
import { emptyInvoice, parseAppData, validateInvoice } from './model'

describe('csv', () => {
  it('BOM付きで日本語ヘッダーを含む', () => {
    const inv = emptyInvoice({ name: 'A', registrationNumber: '', address: '', contact: '', bank: '' })
    inv.items = [{ description: '制作費', quantity: 1, unitPriceYen: 1000, taxRate: 10 }]
    const csv = buildInvoiceCsv(inv)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('品名,数量,単価(円),税率(%),金額(円)')
    expect(csv).toContain('合計,1000,100,1100')
    expect(buildInvoiceListCsv([inv]).charCodeAt(0)).toBe(0xfeff)
  })
  it('CSVインジェクションとカンマ・引用符をエスケープする', () => {
    expect(escapeCsvField('=1+1')).toBe("'=1+1")
    expect(escapeCsvField('@x')).toBe("'@x")
    expect(escapeCsvField('-500')).toBe('-500')
    expect(escapeCsvField('a,b')).toBe('"a,b"')
    expect(escapeCsvField('say "hi"')).toBe('"say ""hi"""')
  })
  it('ファイル名は英数字のみ', () => {
    expect(safeFileStem('2026-001')).toBe('2026-001')
    expect(safeFileStem('請求書/１')).toBe('draft')
  })
})

describe('model', () => {
  const issuer = { name: 'A', registrationNumber: '', address: '', contact: '', bank: '' }
  it('必須項目と登録番号の検証', () => {
    const inv = emptyInvoice({ ...issuer, name: '' })
    expect(validateInvoice(inv).length).toBeGreaterThan(0)
    const ok = emptyInvoice(issuer)
    ok.clientName = '株式会社テスト'
    ok.items = [{ description: 'x', quantity: 1, unitPriceYen: 1, taxRate: 10 }]
    expect(validateInvoice(ok)).toEqual([])
    ok.issuer.registrationNumber = 'T123'
    expect(validateInvoice(ok).join()).toContain('登録番号')
    ok.issuer.registrationNumber = 'T1234567890123'
    ok.items[0].quantity = NaN
    expect(validateInvoice(ok).join()).toContain('数量')
  })
  it('不正なインポートを拒否し、正しいものを往復できる', () => {
    expect(() => parseAppData('not json')).toThrow()
    expect(() => parseAppData('{"version":2}')).toThrow()
    const inv = emptyInvoice(issuer)
    inv.items = [{ description: '日本語', quantity: 2, unitPriceYen: 300, taxRate: 8 }]
    const text = '﻿' + JSON.stringify({ version: 1, issuer, invoices: [inv] })
    const back = parseAppData(text)
    expect(back.invoices[0].items[0]).toEqual(inv.items[0])
  })
})
