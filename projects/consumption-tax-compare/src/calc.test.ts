import { describe, expect, it } from 'vitest'
import { compare, daysUntilKaniDeadline, parseAmount, salesTaxNational, validateInput, type TaxInput } from './calc'

const base: TaxInput = {
  year: 2027,
  sales: [{ category: 5, rate: 10, amountYen: 5_500_000 }],
  purchase10Yen: 1_100_000,
  purchase8Yen: 0,
  baseTaxableSalesYen: 4_000_000,
  becameTaxableByInvoice: true,
}

const get = (r: ReturnType<typeof compare>, id: string) => r.methods.find((m) => m.id === id)!

describe('compare', () => {
  it('売上税込550万円の売上税額（国税7.8%）は390,000円', () => {
    expect(salesTaxNational(base.sales)).toBe(390_000)
  })
  it('本則課税: 売上税額390,000−仕入税額78,000=312,000（国）+地方88,000', () => {
    const r = compare(base)
    expect(get(r, 'honsoku').nationalYen).toBe(312_000)
    expect(get(r, 'honsoku').localYen).toBe(88_000)
    expect(get(r, 'honsoku').totalYen).toBe(400_000)
  })
  it('簡易課税（第5種50%）: 国税195,000+地方55,000=250,000', () => {
    const r = compare(base)
    expect(get(r, 'kani').totalYen).toBe(250_000)
  })
  it('3割特例（2027）: 国税117,000+地方33,000=150,000、2割特例は対象外', () => {
    const r = compare(base)
    expect(get(r, 'wari3').eligible).toBe(true)
    expect(get(r, 'wari3').totalYen).toBe(150_000)
    expect(get(r, 'wari2').eligible).toBe(false)
    expect(r.recommended).toBe('wari3')
  })
  it('2割特例（2026）: 国税78,000+地方22,000=100,000、3割は対象外', () => {
    const r = compare({ ...base, year: 2026 })
    expect(get(r, 'wari2').totalYen).toBe(100_000)
    expect(get(r, 'wari3').eligible).toBe(false)
    expect(r.recommended).toBe('wari2')
  })
  it('2029年以降は特例が使えない', () => {
    const r = compare({ ...base, year: 2029 })
    expect(get(r, 'wari2').eligible).toBe(false)
    expect(get(r, 'wari3').eligible).toBe(false)
    expect(r.recommended).toBe('kani')
  })
  it('基準期間5,000万円超は簡易課税不可', () => {
    const r = compare({ ...base, baseTaxableSalesYen: 60_000_000 })
    expect(get(r, 'kani').eligible).toBe(false)
    expect(get(r, 'menzei').eligible).toBe(false)
  })
  it('仕入が多いと本則で還付になり推奨される', () => {
    const r = compare({ ...base, year: 2029, purchase10Yen: 11_000_000 })
    expect(get(r, 'honsoku').totalYen).toBeLessThan(0)
    expect(r.recommended).toBe('honsoku')
  })
  it('軽減税率8%の売上を扱える', () => {
    const r = compare({ ...base, sales: [{ category: 2, rate: 8, amountYen: 1_080_000 }] })
    expect(r.salesTaxNationalYen).toBe(62_400)
  })
  it('複数事業区分はみなし仕入率が加重平均される', () => {
    const r = compare({
      ...base,
      year: 2029,
      sales: [
        { category: 1, rate: 10, amountYen: 1_100_000 },
        { category: 6, rate: 10, amountYen: 1_100_000 },
      ],
    })
    // 売上税額国税 156,000 × 平均65% = 101,400 控除 → 国税54,600→54,600、地方15,400
    expect(get(r, 'kani').nationalYen).toBe(54_600)
  })
  it('売上0円でも例外なく0円', () => {
    const r = compare({ ...base, sales: [{ category: 5, rate: 10, amountYen: 0 }], purchase10Yen: 0 })
    for (const m of r.methods) expect(m.totalYen).toBe(0)
  })
})

describe('parseAmount / validate / deadline', () => {
  it('全角数字とカンマ・円を解釈する', () => {
    expect(parseAmount('１，２３４，５６７円')).toBe(1234567)
    expect(parseAmount('')).toBe(0)
    expect(parseAmount('abc')).toBeNaN()
  })
  it('負数・NaN・巨大値を弾く', () => {
    expect(validateInput({ ...base, purchase10Yen: -1 }).length).toBeGreaterThan(0)
    expect(validateInput({ ...base, sales: [{ category: 1, rate: 10, amountYen: NaN }] }).length).toBeGreaterThan(0)
    expect(validateInput({ ...base, baseTaxableSalesYen: 1e13 }).length).toBeGreaterThan(0)
    expect(validateInput(base)).toEqual([])
  })
  it('簡易課税の届出期限（2027年分は2026-12-31）', () => {
    expect(daysUntilKaniDeadline(2027, new Date(2026, 10, 29))).toBe(32)
    expect(daysUntilKaniDeadline(2027, new Date(2027, 0, 5))).toBeLessThan(0)
  })
})
