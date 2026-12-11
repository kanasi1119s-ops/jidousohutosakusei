import { describe, expect, it } from 'vitest'
import {
  directLimit,
  estimateLimit,
  incomeTaxRateFor,
  limitFromResidentTax,
  parseYenInput,
  salaryDeduction,
  type EstimateInput,
} from './calc'

const base: EstimateInput = {
  annualSalaryYen: 5_000_000,
  socialInsuranceYen: null,
  hasSpouse: false,
  dependents: 0,
  specificDependents: 0,
  otherDeductionsYen: 0,
}

describe('給与所得控除', () => {
  it('最低保障額が適用される', () => {
    expect(salaryDeduction(1_000_000)).toBe(740_000)
  })
  it('収入が最低保障額未満なら収入全額', () => {
    expect(salaryDeduction(500_000)).toBe(500_000)
  })
  it('通常帯の計算式', () => {
    expect(salaryDeduction(5_000_000)).toBe(1_440_000)
  })
  it('上限は195万円', () => {
    expect(salaryDeduction(20_000_000)).toBe(1_950_000)
  })
})

describe('上限額の計算式', () => {
  it('所得割額×20%÷(90%−税率×1.021)+2000', () => {
    // 235,500*0.2/(0.9-0.05*1.021)+2000
    expect(limitFromResidentTax(235_500, 0.05)).toBe(Math.floor(47_100 / 0.84895 + 2000))
  })
  it('所得割額が0なら0', () => {
    expect(limitFromResidentTax(0, 0.1)).toBe(0)
  })
  it('税率が高いほど上限が増える', () => {
    expect(limitFromResidentTax(300_000, 0.2)!).toBeGreaterThan(limitFromResidentTax(300_000, 0.1)!)
  })
  it('直接入力モード', () => {
    const r = directLimit(250_000, 0.1)
    expect(r.limitYen).toBe(Math.floor(50_000 / (0.9 - 0.1021) + 2000))
    expect(r.breakdown).toBeNull()
  })
})

describe('概算', () => {
  it('年収500万円・独身の目安が妥当な範囲', () => {
    const r = estimateLimit(base)
    expect(r.limitYen).toBeGreaterThan(40_000)
    expect(r.limitYen).toBeLessThan(80_000)
    expect(r.breakdown!.residentTaxTaxableYen).toBe(2_380_000)
    expect(r.residentIncomeTaxYen).toBe(235_500)
  })
  it('年収が高いほど上限が増える', () => {
    const a = estimateLimit({ ...base, annualSalaryYen: 4_000_000 }).limitYen!
    const b = estimateLimit({ ...base, annualSalaryYen: 8_000_000 }).limitYen!
    expect(b).toBeGreaterThan(a)
  })
  it('扶養・配偶者がいると上限が下がる', () => {
    const solo = estimateLimit(base).limitYen!
    const fam = estimateLimit({ ...base, hasSpouse: true, dependents: 1 }).limitYen!
    expect(fam).toBeLessThan(solo)
  })
  it('年収が低く課税所得が0なら上限0', () => {
    expect(estimateLimit({ ...base, annualSalaryYen: 1_000_000 }).limitYen).toBe(0)
  })
  it('異常値（NaN・負数）でも例外にならない', () => {
    expect(estimateLimit({ ...base, annualSalaryYen: NaN }).limitYen).toBe(0)
    expect(estimateLimit({ ...base, annualSalaryYen: -5, dependents: -3 }).limitYen).toBe(0)
  })
  it('巨大な年収でも有限の値', () => {
    const r = estimateLimit({ ...base, annualSalaryYen: 1e12 })
    expect(Number.isFinite(r.limitYen!)).toBe(true)
  })
})

describe('所得税率', () => {
  it.each([
    [1_950_000, 0.05],
    [1_950_001, 0.1],
    [6_950_000, 0.2],
    [50_000_000, 0.45],
  ])('課税所得 %i → %f', (t, rate) => {
    expect(incomeTaxRateFor(t)).toBe(rate)
  })
})

describe('parseYenInput', () => {
  it.each([
    ['500000', 500000],
    ['５００，０００円', 500000],
    ['  1,234 ', 1234],
    ['¥30000', 30000],
  ])('%s → %i', (s, n) => {
    expect(parseYenInput(s)).toBe(n)
  })
  it.each(['', 'abc', '12.5', '-100', '1e5'])('不正な入力 %s は null', (s) => {
    expect(parseYenInput(s)).toBeNull()
  })
})
