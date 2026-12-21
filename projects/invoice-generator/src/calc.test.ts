import { describe, expect, it } from 'vitest'
import { applyRounding, computeTotals, computeWithholding, validateItems, type LineItem } from './calc'
import { isValidRegistrationNumber, normalizeRegistrationNumber, parseNumber, safeFileToken } from './normalize'
import { buildInvoiceListCsv, escapeCsvField } from './csv'
import { parseBackup, type Invoice } from './model'

const item = (q: number, p: number, r: 10 | 8 = 10): LineItem => ({ description: 'x', quantity: q, unitPriceYen: p, taxRate: r })

describe('computeTotals', () => {
  it('税率ごとに1回だけ端数処理する', () => {
    // 10%: 333+333+333=999 → 99.9 → floor 99 / 行ごとに処理すると 33*3=99 で同じだが、ここでは切り上げで差が出る
    const t = computeTotals([item(1, 333), item(1, 333), item(1, 333)], 'ceil', false)
    expect(t.groups).toEqual([{ rate: 10, subtotalYen: 999, taxYen: 100 }])
    expect(t.totalYen).toBe(1099)
  })
  it('10%と8%を分けて集計する', () => {
    const t = computeTotals([item(2, 1000, 10), item(3, 500, 8)], 'floor', false)
    expect(t.groups).toEqual([
      { rate: 10, subtotalYen: 2000, taxYen: 200 },
      { rate: 8, subtotalYen: 1500, taxYen: 120 },
    ])
    expect(t.totalYen).toBe(3820)
  })
  it('小数数量でも浮動小数点誤差で1円ずれない', () => {
    expect(applyRounding(1.1 * 100, 'floor')).toBe(110)
    expect(applyRounding(0.7 * 3 * 100, 'floor')).toBe(210)
  })
  it('四捨五入', () => {
    const t = computeTotals([item(1, 105)], 'round', false)
    expect(t.taxYen).toBe(11) // 10.5 → 11
  })
  it('源泉徴収: 100万円以下と超過', () => {
    expect(computeWithholding(100000)).toBe(10210)
    expect(computeWithholding(1000000)).toBe(102100)
    expect(computeWithholding(1500000)).toBe(102100 + 102100)
    expect(computeWithholding(0)).toBe(0)
  })
  it('源泉徴収あり: 請求額 = 合計 - 源泉', () => {
    const t = computeTotals([item(1, 100000)], 'floor', true)
    expect(t.totalYen).toBe(110000)
    expect(t.withholdingYen).toBe(10210)
    expect(t.payableYen).toBe(99790)
  })
})

describe('validateItems', () => {
  it('空・負数・巨大値を検出する', () => {
    expect(validateItems([])).toHaveLength(1)
    expect(validateItems([item(-1, 100)])).toHaveLength(1)
    expect(validateItems([item(1, NaN)])).toHaveLength(1)
    expect(validateItems([item(1e6, 1e6)])).toHaveLength(1)
    expect(validateItems([item(1, 100)])).toHaveLength(0)
  })
})

describe('normalize', () => {
  it('全角数字・カンマ・円記号を受け付ける', () => {
    expect(parseNumber('１，２３４')).toBe(1234)
    expect(parseNumber('¥5,000円')).toBe(5000)
    expect(parseNumber('１．５')).toBe(1.5)
    expect(Number.isNaN(parseNumber('abc'))).toBe(true)
    expect(Number.isNaN(parseNumber(''))).toBe(true)
  })
  it('登録番号の正規化と検証', () => {
    expect(normalizeRegistrationNumber('ｔ１２３４-５６７８ 90123')).toBe('T1234567890123')
    expect(isValidRegistrationNumber('T1234567890123')).toBe(true)
    expect(isValidRegistrationNumber('T123')).toBe(false)
    expect(isValidRegistrationNumber('1234567890123')).toBe(false)
  })
  it('ファイル名は英数字のみ', () => {
    expect(safeFileToken('請求書 No.001')).toBe('No-001')
    expect(safeFileToken('請求書')).toBe('invoice')
  })
})

describe('csv', () => {
  it('BOM付きで日本語ヘッダーを出力する', () => {
    const csv = buildInvoiceListCsv([])
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('請求書番号')
  })
  it('CSVインジェクションと引用符をエスケープする', () => {
    expect(escapeCsvField('=SUM(A1)')).toBe("'=SUM(A1)")
    expect(escapeCsvField('a,"b"')).toBe('"a,""b"""')
  })
  it('請求書行を出力する', () => {
    const inv: Invoice = {
      id: '1', number: 'A-1', issueDate: '2026-12-21', dueDate: '', clientName: '株式会社テスト',
      items: [item(1, 1000)], rounding: 'floor', withholding: false, note: '',
    }
    expect(buildInvoiceListCsv([inv])).toContain('A-1,2026-12-21,,株式会社テスト,1000,100,0,1100')
  })
})

describe('parseBackup', () => {
  it('BOM付きJSONと不正値のサニタイズ', () => {
    const d = parseBackup('\uFEFF' + JSON.stringify({ version: 1, issuer: { name: 'A' }, invoices: [{ id: 'x', items: [{ quantity: -5, unitPriceYen: 'a', taxRate: 3 }] }, { nope: 1 }] }))
    expect(d.issuer.name).toBe('A')
    expect(d.invoices).toHaveLength(1)
    expect(d.invoices[0].items[0]).toMatchObject({ quantity: 0, unitPriceYen: 0, taxRate: 10 })
  })
  it('不正な形式は例外', () => {
    expect(() => parseBackup('not json')).toThrow()
    expect(() => parseBackup('{"version":2}')).toThrow()
    expect(() => parseBackup('[]')).toThrow()
  })
})
