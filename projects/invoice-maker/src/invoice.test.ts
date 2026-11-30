import { describe, expect, it } from 'vitest'
import { asciiSlug, calcTotals, emptyInvoice, escapeHtml, isValidRegistrationNumber, lineAmount, nextInvoiceNumber, normalizeRegistrationNumber, parseNumberInput, validateInvoice, emptyIssuer, type LineItem } from './invoice'

const it10 = (unitPrice: number, quantity = 1): LineItem => ({ id: 'x' + unitPrice, name: 'a', quantity, unitPrice, taxRate: 10 })

describe('parseNumberInput', () => {
  it('全角数字・カンマ・円記号を解釈する', () => {
    expect(parseNumberInput('１，２３４')).toBe(1234)
    expect(parseNumberInput('¥1,000円')).toBe(1000)
    expect(parseNumberInput('１．５')).toBe(1.5)
    expect(parseNumberInput('－500')).toBe(-500)
  })
  it('不正な入力は NaN', () => {
    expect(parseNumberInput('')).toBeNaN()
    expect(parseNumberInput('abc')).toBeNaN()
    expect(parseNumberInput('1e5')).toBeNaN()
  })
})

describe('calcTotals', () => {
  it('税率ごとに1回だけ端数処理する（インボイス方式）', () => {
    // 税抜 333円 x 3行 = 999円 → 10% = 99.9 → 切り捨て99（行ごとに処理すると 33x3=99 で同じだが、四捨五入では差が出る）
    const items = [it10(15), it10(15), it10(15)] // 合計45 → 4.5
    expect(calcTotals(items, 'floor').tax).toBe(4)
    expect(calcTotals(items, 'round').tax).toBe(5) // 行ごとなら 1.5→2 x3 = 6 になる
    expect(calcTotals(items, 'ceil').tax).toBe(5)
  })
  it('税率別に集計し合計する', () => {
    const items: LineItem[] = [
      { id: '1', name: 'a', quantity: 2, unitPrice: 1000, taxRate: 10 },
      { id: '2', name: 'b', quantity: 1, unitPrice: 500, taxRate: 8 },
      { id: '3', name: 'c', quantity: 1, unitPrice: 300, taxRate: 0 },
    ]
    const t = calcTotals(items, 'floor')
    expect(t.byRate.find((r) => r.rate === 10)).toMatchObject({ subtotal: 2000, tax: 200 })
    expect(t.byRate.find((r) => r.rate === 8)).toMatchObject({ subtotal: 500, tax: 40 })
    expect(t.byRate.find((r) => r.rate === 0)).toMatchObject({ subtotal: 300, tax: 0 })
    expect(t.subtotal).toBe(2800)
    expect(t.tax).toBe(240)
    expect(t.total).toBe(3040)
  })
  it('小数の数量でも浮動小数点誤差が出ない', () => {
    expect(lineAmount({ quantity: 0.1, unitPrice: 30 }, 'floor')).toBe(3)
    expect(lineAmount({ quantity: 1.1, unitPrice: 100 }, 'floor')).toBe(110)
  })
  it('回帰: 10億円超の巨大金額でも1円の誤差が出ない（Round 2で検出）', () => {
    const t = calcTotals([{ id: 'b', name: 'a', quantity: 99999, unitPrice: 9999999, taxRate: 10 }], 'floor')
    expect(t.subtotal).toBe(999989900001)
    expect(t.tax).toBe(99998990000)
    expect(t.total).toBe(1099988890001)
  })
  it('値引き（マイナス）行を扱える', () => {
    const t = calcTotals([it10(1000), it10(-100)], 'floor')
    expect(t.subtotal).toBe(900)
    expect(t.tax).toBe(90)
  })
  it('明細なしは0円', () => {
    expect(calcTotals([], 'floor').total).toBe(0)
  })
})

describe('登録番号', () => {
  it('正規化と形式検証', () => {
    expect(normalizeRegistrationNumber('ｔ１２３４-５６７８ 90１２３')).toBe('T1234567890123')
    expect(isValidRegistrationNumber('T1234567890123')).toBe(true)
    expect(isValidRegistrationNumber('T123')).toBe(false)
    expect(isValidRegistrationNumber('1234567890123')).toBe(false)
    expect(isValidRegistrationNumber('')).toBe(false)
  })
})

describe('validateInvoice', () => {
  it('未入力項目を指摘する', () => {
    const inv = emptyInvoice([])
    const problems = validateInvoice(inv, emptyIssuer())
    const fields = problems.map((p) => p.field)
    expect(fields).toContain('issuer.name')
    expect(fields).toContain('issuer.registrationNumber')
    expect(fields).toContain('customer')
  })
  it('必要項目がそろえば指摘なし', () => {
    const inv = emptyInvoice([])
    inv.customer = '株式会社テスト'
    inv.items[0].name = '作業費'
    const issuer = { ...emptyIssuer(), name: '山田太郎', registrationNumber: 'T1234567890123' }
    expect(validateInvoice(inv, issuer)).toEqual([])
  })
})

describe('その他', () => {
  it('escapeHtml', () => {
    expect(escapeHtml('<img src=x onerror="a">&\'')).toBe('&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;')
  })
  it('asciiSlug は日本語を除去して英数字のみにする', () => {
    expect(asciiSlug('2026/11 請求#1')).toBe('2026-11-1')
    expect(asciiSlug('請求書')).toBe('invoice')
  })
  it('請求書番号は重複しない', () => {
    const d = new Date(2026, 10, 30)
    const a = emptyInvoice([], d)
    expect(a.number).toBe('202611-001')
    const b = { ...a, number: '202611-002' }
    expect(nextInvoiceNumber([a, b], d)).toBe('202611-003')
  })
})
