import { describe, it, expect } from 'vitest'
import { calcTotals, lineAmountYen, parseNumber, isValidRegistrationNumber, normalizeRegistrationNumber, type Line } from './calc'
import { buildInvoicesCsv } from './csv'
import { parseAppData, type Invoice } from './model'

const L = (q: number, u: number, r: 10 | 8 | 0 = 10): Line => ({ description: 'x', quantity: q, unitPriceYen: u, taxRate: r })

describe('calc', () => {
  it('税率ごとに1回だけ端数処理する', () => {
    // 10%: 333+333+333=999 → 99.9 → 切り捨て99
    const t = calcTotals([L(1, 333), L(1, 333), L(1, 333)], 'floor')
    expect(t.byRate[0].subtotalYen).toBe(999)
    expect(t.byRate[0].taxYen).toBe(99)
    expect(t.totalYen).toBe(1098)
  })
  it('切り上げ・四捨五入', () => {
    expect(calcTotals([L(1, 999)], 'ceil').taxYen).toBe(100) // 99.9
    expect(calcTotals([L(1, 995)], 'round').taxYen).toBe(100) // 99.5
    expect(calcTotals([L(1, 994)], 'round').taxYen).toBe(99) // 99.4
    expect(calcTotals([L(1, 994)], 'floor').taxYen).toBe(99)
  })
  it('10%と8%と非課税を区分する', () => {
    const t = calcTotals([L(1, 1000, 10), L(2, 500, 8), L(1, 300, 0)], 'floor')
    expect(t.byRate.map((r) => [r.subtotalYen, r.taxYen])).toEqual([[1000, 100], [1000, 80], [300, 0]])
    expect(t.totalYen).toBe(2480)
  })
  it('小数数量の浮動小数点誤差が出ない', () => {
    expect(lineAmountYen(L(1.15, 100), 'floor')).toBe(115)
    expect(lineAmountYen(L(0.1, 30), 'floor')).toBe(3)
  })
  it('値引き行（負の単価）は対称に丸める', () => {
    const t = calcTotals([L(1, 1000), L(1, -1)], 'floor')
    expect(t.byRate[0].subtotalYen).toBe(999)
  })
  it('全角数字を数値化できる', () => {
    expect(parseNumber('１,２３４')).toBe(1234)
    expect(parseNumber('1.5')).toBe(1.5)
    expect(Number.isNaN(parseNumber('abc'))).toBe(true)
    expect(Number.isNaN(parseNumber(''))).toBe(true)
  })
  it('登録番号の形式検証', () => {
    expect(isValidRegistrationNumber('T1234567890123')).toBe(true)
    expect(isValidRegistrationNumber('ｔ１２３４５６７８９０１２３')).toBe(true)
    expect(normalizeRegistrationNumber(' t-1234567890123 ')).toBe('T1234567890123')
    expect(isValidRegistrationNumber('T123')).toBe(false)
    expect(isValidRegistrationNumber('1234567890123')).toBe(false)
  })
})

const inv = (over: Partial<Invoice> = {}): Invoice => ({
  id: 'a', number: 'INV-1', issueDate: '2026-12-19', dueDate: '2027-01-31', clientName: '株式会社テスト',
  notes: '', rounding: 'floor', lines: [L(1, 1000)], ...over,
})

describe('csv', () => {
  it('BOM付きUTF-8で日本語ヘッダーを出力する', () => {
    const csv = buildInvoicesCsv([inv()])
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('請求番号')
    expect(csv).toContain('株式会社テスト')
    expect(Array.from(new TextEncoder().encode(csv).slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
  })
  it('数式として解釈される先頭文字を無害化する', () => {
    expect(buildInvoicesCsv([inv({ clientName: '=HYPERLINK("x")' })])).toContain(`"'=HYPERLINK(""x"")"`)
  })
})

describe('import', () => {
  const base = { version: 1, issuer: { name: 'a', registrationNumber: '', address: '', contact: '', bank: '' }, invoices: [inv()] }
  it('正常データと先頭BOMを受け付ける', () => {
    expect(parseAppData('\uFEFF' + JSON.stringify(base)).invoices).toHaveLength(1)
  })
  it('不正データを拒否する', () => {
    expect(() => parseAppData('not json')).toThrow()
    expect(() => parseAppData(JSON.stringify({ ...base, version: 2 }))).toThrow()
    const bad = structuredClone(base)
    bad.invoices[0].lines[0].taxRate = 5 as never
    expect(() => parseAppData(JSON.stringify(bad))).toThrow()
    const bad2 = structuredClone(base)
    ;(bad2.invoices[0].lines[0] as { quantity: unknown }).quantity = '1'
    expect(() => parseAppData(JSON.stringify(bad2))).toThrow()
  })
})

describe('round2 regression', () => {
  it('インポートで巨大金額を拒否する', () => {
    const base = { version: 1, issuer: { name: '', registrationNumber: '', address: '', contact: '', bank: '' },
      invoices: [{ id: 'a', number: 'x', issueDate: '', dueDate: '', clientName: '', notes: '', rounding: 'floor',
        lines: [{ description: 'x', quantity: 1e7, unitPriceYen: 1e10, taxRate: 10 }] }] }
    expect(() => parseAppData(JSON.stringify(base))).toThrow()
  })
})
