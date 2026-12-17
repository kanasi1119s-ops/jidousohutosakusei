import { describe, it, expect } from 'vitest'
import {
  calculateLimit, salaryDeduction, parseYenText, validateTaxInput, summarizeLedger,
  daysUntilDeadline, validateDonation, type TaxInput, type Donation,
} from './calc'

const base: TaxInput = {
  salaryYen: 5_000_000, socialInsuranceYen: null, spouse: false,
  generalDependents: 0, specificDependents: 0, elderlyDependents: 0,
  otherDeductionYen: 0, residentTaxCreditYen: 0,
}

describe('給与所得控除（令和8年分）', () => {
  it('220万円以下は一律74万円', () => {
    expect(salaryDeduction(1_000_000)).toBe(740_000)
    expect(salaryDeduction(2_200_000)).toBe(740_000)
  })
  it('境界をまたいでも連続する', () => {
    expect(salaryDeduction(2_200_001)).toBe(740_000)
    expect(salaryDeduction(3_600_000)).toBe(1_160_000)
    expect(salaryDeduction(6_600_000)).toBe(1_760_000)
    expect(salaryDeduction(8_500_000)).toBe(1_950_000)
    expect(salaryDeduction(20_000_000)).toBe(1_950_000)
  })
  it('収入が74万円未満なら収入を超えない', () => {
    expect(salaryDeduction(500_000)).toBe(500_000)
  })
})

describe('控除上限額', () => {
  it('年収500万円・独身の手計算例と一致する', () => {
    const r = calculateLimit(base)
    expect(r.salaryIncomeYen).toBe(3_560_000)
    expect(r.socialInsuranceYen).toBe(750_000)
    expect(r.incomeTaxTaxableYen).toBe(1_770_000)
    expect(r.incomeTaxRate).toBe(0.05)
    expect(r.residentTaxableYen).toBe(2_380_000)
    expect(r.adjustmentDeductionYen).toBe(2_500)
    expect(r.residentLevyYen).toBe(235_500)
    expect(r.limitYen).toBe(57_480)
    expect(r.safeLimitYen).toBe(51_000)
  })
  it('年収が上がると上限額も増える（単調性）', () => {
    let prev = -1
    for (let s = 3_000_000; s <= 12_000_000; s += 500_000) {
      const l = calculateLimit({ ...base, salaryYen: s }).limitYen
      expect(l).toBeGreaterThan(prev)
      prev = l
    }
  })
  it('配偶者・扶養がいると上限額は下がる', () => {
    const a = calculateLimit(base).limitYen
    expect(calculateLimit({ ...base, spouse: true }).limitYen).toBeLessThan(a)
    expect(calculateLimit({ ...base, specificDependents: 1 }).limitYen).toBeLessThan(a)
  })
  it('住宅ローン控除等の税額控除で下がり、所得割を超えると0', () => {
    const a = calculateLimit(base).limitYen
    expect(calculateLimit({ ...base, residentTaxCreditYen: 100_000 }).limitYen).toBeLessThan(a)
    expect(calculateLimit({ ...base, residentTaxCreditYen: 9_999_999 }).limitYen).toBe(0)
  })
  it('住民税が非課税の低収入では0円', () => {
    expect(calculateLimit({ ...base, salaryYen: 1_000_000 }).limitYen).toBe(0)
    expect(calculateLimit({ ...base, salaryYen: 0 }).limitYen).toBe(0)
  })
  it('社会保険料を明示するとそれが使われる', () => {
    const r = calculateLimit({ ...base, socialInsuranceYen: 600_000 })
    expect(r.socialInsuranceEstimated).toBe(false)
    expect(r.limitYen).toBeGreaterThan(calculateLimit(base).limitYen)
  })
  it('上限2,000万円でも計算できる', () => {
    const r = calculateLimit({ ...base, salaryYen: 20_000_000 })
    expect(r.incomeTaxRate).toBe(0.33)
    expect(r.limitYen).toBeGreaterThan(500_000)
  })
})

describe('入力検証', () => {
  it('不正値を検出する', () => {
    expect(validateTaxInput({ ...base, salaryYen: -1 }).length).toBe(1)
    expect(validateTaxInput({ ...base, salaryYen: 20_000_001 }).length).toBe(1)
    expect(validateTaxInput({ ...base, salaryYen: 1.5 }).length).toBe(1)
    expect(validateTaxInput({ ...base, salaryYen: NaN }).length).toBe(1)
    expect(validateTaxInput({ ...base, socialInsuranceYen: 9_000_000 }).length).toBe(1)
    expect(validateTaxInput({ ...base, generalDependents: 21 }).length).toBe(1)
    expect(() => calculateLimit({ ...base, salaryYen: -1 })).toThrow()
  })
})

describe('parseYenText', () => {
  it('全角数字・カンマ・円を解釈する', () => {
    expect(parseYenText('５，０００，０００')).toBe(5_000_000)
    expect(parseYenText('500万')).toBeNaN()
    expect(parseYenText('1,234円')).toBe(1234)
    expect(parseYenText('  ')).toBeNull()
    expect(parseYenText('abc')).toBeNaN()
    expect(parseYenText('-５')).toBe(-5)
  })
})

const d = (o: Partial<Donation>): Donation => ({
  id: 'x', date: '2026-12-01', municipality: 'A市', amountYen: 10000, method: 'onestop', documentsDone: false, ...o,
})

describe('寄附台帳', () => {
  it('対象年の合計と残り枠を出す', () => {
    const s = summarizeLedger([d({}), d({ amountYen: 20000, municipality: 'B町' }), d({ date: '2025-12-31' })], 50000)
    expect(s.targetTotalYen).toBe(30000)
    expect(s.remainingYen).toBe(20000)
    expect(s.otherYearCount).toBe(1)
    expect(s.over).toBe(false)
  })
  it('上限超過とワンストップ6自治体を検出する', () => {
    const many = ['A', 'B', 'C', 'D', 'E', 'F'].map((m, i) => d({ id: String(i), municipality: m + '市' }))
    const s = summarizeLedger(many, 50000)
    expect(s.oneStopOverLimit).toBe(true)
    expect(s.over).toBe(true)
    expect(summarizeLedger([], null).remainingYen).toBeNull()
  })
  it('同一自治体への複数回寄附は1自治体と数える', () => {
    const s = summarizeLedger([d({ id: '1' }), d({ id: '2', amountYen: 5000 })], null)
    expect(s.oneStopMunicipalities).toBe(1)
  })
  it('寄附の入力検証', () => {
    expect(validateDonation({ date: '2026-12-01', municipality: 'A市', amountYen: 10000, method: 'onestop' })).toEqual([])
    expect(validateDonation({ date: '2026-13-45', municipality: '', amountYen: 100, method: 'onestop' }).length).toBe(3)
  })
})

describe('期限', () => {
  it('残り日数', () => {
    expect(daysUntilDeadline(new Date(2026, 11, 17, 10))).toBe(14)
    expect(daysUntilDeadline(new Date(2026, 11, 31, 23))).toBe(0)
    expect(daysUntilDeadline(new Date(2027, 0, 1))).toBeNull()
  })
})
