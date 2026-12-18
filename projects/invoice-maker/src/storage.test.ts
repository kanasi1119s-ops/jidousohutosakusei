import { describe, expect, it } from 'vitest'
import { emptyData, parseBackupText, sanitizeData, dataToJsonBlob } from './storage'
import { buildInvoicesCsv, escapeCsvField } from './csv'

describe('バックアップ', () => {
  it('往復しても内容が変わらない（日本語を含む）', async () => {
    const d = emptyData()
    d.issuer.name = '山田太郎'
    d.invoices.push({
      id: 'a', number: '20261218-01', issueDate: '2026-12-18', dueDate: '2027-01-31', clientName: '株式会社テスト', subject: '制作費',
      notes: '備考\n二行目', priceMode: 'inclusive', rounding: 'round', withholding: true, updatedAt: 'x',
      items: [{ id: 'i', name: '設計', quantity: 1.5, unitPrice: 1000, taxRate: 8 }],
    })
    d.currentId = 'a'
    const blob = dataToJsonBlob(d)
    expect(blob.type).toBe('application/json;charset=utf-8')
    const text = await new Promise<string>((resolve) => {
      const fr = new FileReader()
      fr.onload = () => resolve(String(fr.result))
      fr.readAsText(blob, 'utf-8')
    })
    expect(parseBackupText(text)).toEqual(d)
  })
  it('BOM付きでも読める', () => {
    expect(parseBackupText('\uFEFF' + JSON.stringify(emptyData()))).toEqual(emptyData())
  })
  it('不正な形式は例外', () => {
    expect(() => parseBackupText('not json')).toThrow()
    expect(() => parseBackupText('[]')).toThrow()
    expect(() => parseBackupText('{"version":2,"invoices":[]}')).toThrow()
    expect(() => parseBackupText('{"version":1}')).toThrow()
  })
  it('不正な値はサニタイズされる', () => {
    const d = sanitizeData({ version: 1, invoices: [{ items: [{ taxRate: 99, quantity: 'x', unitPrice: null }], rounding: 'zzz' }] })
    expect(d.invoices[0].items[0]).toMatchObject({ taxRate: 10, quantity: 0, unitPrice: 0 })
    expect(d.invoices[0].rounding).toBe('floor')
  })
})

describe('CSV', () => {
  it('BOM付きUTF-8で、日本語ヘッダを含む', () => {
    const csv = buildInvoicesCsv([])
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('請求書番号')
  })
  it('数式インジェクションを無害化し、カンマ・引用符をエスケープする', () => {
    expect(escapeCsvField('=SUM(A1)')).toBe("'=SUM(A1)")
    expect(escapeCsvField('@x')).toBe("'@x")
    expect(escapeCsvField('a,b')).toBe('"a,b"')
    expect(escapeCsvField('a"b')).toBe('"a""b"')
  })
})
