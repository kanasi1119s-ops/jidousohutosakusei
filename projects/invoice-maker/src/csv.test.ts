import { describe, expect, it } from 'vitest'
import { buildInvoicesCsv, buildInvoicesCsvBlob, sanitizeCsvText } from './csv'
import { emptyInvoice } from './invoice'

describe('CSV', () => {
  it('BOM付きUTF-8で日本語ヘッダーを出力する', () => {
    const inv = emptyInvoice([])
    inv.customer = '株式会社テスト, "引用"'
    inv.items[0] = { id: '1', name: 'a', quantity: 2, unitPrice: 1000, taxRate: 10 }
    const csv = buildInvoicesCsv([inv])
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('請求書番号')
    expect(csv).toContain('"株式会社テスト, ""引用"""')
    expect(csv).toContain(',2000,200,2200,')
    expect(buildInvoicesCsvBlob([inv]).type).toBe('text/csv;charset=utf-8')
    const bytes = new TextEncoder().encode(csv)
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  })
  it('数式として解釈されうる先頭文字を無害化する', () => {
    expect(sanitizeCsvText('=HYPERLINK("x")')).toBe("'=HYPERLINK(\"x\")")
    expect(sanitizeCsvText('+1')).toBe("'+1")
    expect(sanitizeCsvText('通常')).toBe('通常')
  })
})
