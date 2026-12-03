import { describe, it, expect } from 'vitest'
import {
  calculateLimit,
  DEFAULT_INPUT,
  employmentIncomeDeduction,
  parseYenText,
  validateInput,
  type LimitInput,
} from './calc'

const base = (o: Partial<LimitInput> = {}): LimitInput => ({ ...DEFAULT_INPUT, ...o })

describe('給与所得控除', () => {
  it('境界値で連続している', () => {
    expect(employmentIncomeDeduction(1_900_000)).toBe(650_000)
    expect(employmentIncomeDeduction(1_900_001)).toBe(650_000)
    expect(employmentIncomeDeduction(3_600_000)).toBe(1_160_000)
    expect(employmentIncomeDeduction(10_000_000)).toBe(1_950_000)
    expect(employmentIncomeDeduction(500_000)).toBe(500_000)
  })
})

describe('控除上限額', () => {
  it('年収500万円・独身は概ね6〜7万円台', () => {
    const r = calculateLimit(base())
    expect(r.limitYen).toBeGreaterThan(55_000)
    expect(r.limitYen).toBeLessThan(75_000)
    expect(r.incomeTaxRate).toBe(0.1)
  })
  it('年収が高いほど上限が増える', () => {
    const a = calculateLimit(base({ salaryYen: 4_000_000 })).limitYen
    const b = calculateLimit(base({ salaryYen: 6_000_000 })).limitYen
    const c = calculateLimit(base({ salaryYen: 10_000_000 })).limitYen
    expect(a).toBeLessThan(b)
    expect(b).toBeLessThan(c)
  })
  it('扶養・配偶者がいると上限は下がる', () => {
    const single = calculateLimit(base()).limitYen
    expect(calculateLimit(base({ hasSpouse: true })).limitYen).toBeLessThan(single)
    expect(calculateLimit(base({ dependentsSpecific: 1 })).limitYen).toBeLessThan(single)
  })
  it('所得割が0なら上限は0', () => {
    expect(calculateLimit(base({ salaryYen: 1_000_000 })).limitYen).toBe(0)
    expect(calculateLimit(base({ salaryYen: 0 })).limitYen).toBe(0)
  })
  it('住宅ローン控除(住民税分)で所得割が減ると上限も下がる', () => {
    const a = calculateLimit(base()).limitYen
    const b = calculateLimit(base({ residentTaxCreditYen: 30_000 })).limitYen
    expect(b).toBeLessThan(a)
  })
  it('社会保険料を明示するとその値が使われる', () => {
    const r = calculateLimit(base({ socialInsuranceYen: 900_000 }))
    expect(r.socialInsuranceYen).toBe(900_000)
  })
  it('安全ラインは上限の90%以下で1000円単位', () => {
    const r = calculateLimit(base())
    expect(r.safeLimitYen).toBeLessThanOrEqual(Math.floor(r.limitYen * 0.9))
    expect(r.safeLimitYen % 1000).toBe(0)
  })
  it('結果が一般式 所得割×20%÷(90%-税率×1.021)+2000 と一致する', () => {
    const r = calculateLimit(base({ salaryYen: 6_000_000 }))
    const expected = Math.floor((r.residentTaxIncomePortionYen * 0.2) / (0.9 - r.incomeTaxRate * 1.021) + 2000)
    expect(r.limitYen).toBe(expected)
  })
})

describe('入力の検証と変換', () => {
  it('負数・非数・扶養人数の不正はエラー', () => {
    expect(validateInput(base({ salaryYen: -1 })).length).toBe(1)
    expect(validateInput(base({ salaryYen: NaN })).length).toBe(1)
    expect(validateInput(base({ dependentsGeneral: 1.5 })).length).toBe(1)
    expect(validateInput(base())).toEqual([])
  })
  it('全角数字・カンマ・円を解釈する', () => {
    expect(parseYenText('５，０００，０００円')).toBe(5_000_000)
    expect(parseYenText('1,234')).toBe(1234)
    expect(parseYenText('')).toBeNull()
    expect(parseYenText('abc')).toBeNaN()
  })
})
