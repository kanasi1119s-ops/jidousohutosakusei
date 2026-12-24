import { describe, expect, it } from 'vitest'
import { simulate, validateInput } from './calc'
import { companySizeNote, defaultIncomeYear, isAfterSupportedYears } from './thresholds'
import { buildResultsCsv } from './csv'
import { parseInputFromJsonText } from './storage'

describe('simulate', () => {
  it('計算した年収がしきい値と正しく比較される', () => {
    const result = simulate({
      hourlyWageYen: 1200,
      hoursPerWeek: 20,
      weeksPerMonth: 4.345,
      otherAnnualIncomeYen: 0,
    }, 2026)
    // 1200 * 20 * 4.345 * 12 = 1,251,360円
    expect(Math.round(result.annualIncomeYen)).toBe(1251360)

    const under130 = result.results.find((r) => r.threshold.id === 'social-130')!
    expect(under130.status).toBe('under') // 130万円は下回っている（125万円強）

    const over100 = result.results.find((r) => r.threshold.id === 'resident-tax')!
    expect(over100.status).toBe('over') // 119万円は超えている
  })

  it('年収0の場合はすべてのしきい値を下回る', () => {
    const result = simulate({
      hourlyWageYen: 1000,
      hoursPerWeek: 0,
      weeksPerMonth: 4.345,
      otherAnnualIncomeYen: 0,
    }, 2026)
    expect(result.annualIncomeYen).toBe(0)
    for (const r of result.results) {
      expect(r.status).toBe('under')
    }
  })

  it('週あたり上限時間の目安を計算できる', () => {
    const result = simulate({
      hourlyWageYen: 1000,
      hoursPerWeek: 10,
      weeksPerMonth: 4,
      otherAnnualIncomeYen: 0,
    }, 2026)
    const threshold = result.results.find((r) => r.threshold.id === 'resident-tax')!
    // 119万円 / (1000円 * 4週 * 12ヶ月) = 24.79時間/週 → 切り捨てて24.7
    expect(threshold.maxWeeklyHoursToStayUnder).not.toBeNull()
    expect(threshold.maxWeeklyHoursToStayUnder!).toBe(24.7)
  })

  it('その他収入だけでしきい値を超える場合は上限時間が0になる', () => {
    const result = simulate({
      hourlyWageYen: 1000,
      hoursPerWeek: 5,
      weeksPerMonth: 4,
      otherAnnualIncomeYen: 2000000,
    }, 2026)
    const threshold = result.results.find((r) => r.threshold.id === 'resident-tax')!
    expect(threshold.maxWeeklyHoursToStayUnder).toBe(0)
  })
})

describe('thresholds（令和8年度改正反映）', () => {
  it('2026年分の金額（119/130/136/169/178/207万円）を表示し、撤廃済みの106万円は出さない', () => {
    const r = simulate({ hourlyWageYen: 1500, hoursPerWeek: 20, weeksPerMonth: 4, otherAnnualIncomeYen: 0 }, 2026)
    const tax = r.results.find((x) => x.threshold.id === 'income-tax')!
    expect(tax.thresholdYen).toBe(1780000)
    expect(tax.threshold.confirmed).toBe(true)
    const social = r.results.find((x) => x.threshold.id === 'social-130')!
    expect(social.threshold.confirmed).toBe(true)
    expect(social.threshold.description).toContain('180万円未満')
    expect(r.results.map((x) => x.thresholdYen)).toEqual(
      [1190000, 1300000, 1360000, 1690000, 1780000, 2070000],
    )
  })
  it('しきい値は金額の昇順に並ぶ', () => {
    const r = simulate({ hourlyWageYen: 1000, hoursPerWeek: 10, weeksPerMonth: 4, otherAnnualIncomeYen: 0 }, 2026)
    const ys = r.results.map((x) => x.thresholdYen)
    expect([...ys].sort((a, b) => a - b)).toEqual(ys)
  })
})

describe('validateInput', () => {
  it('負の時給を拒否する', () => {
    const errors = validateInput({
      hourlyWageYen: -100,
      hoursPerWeek: 10,
      weeksPerMonth: 4,
      otherAnnualIncomeYen: 0,
    })
    expect(errors.length).toBeGreaterThan(0)
  })

  it('週168時間を超える入力を拒否する', () => {
    const errors = validateInput({
      hourlyWageYen: 1000,
      hoursPerWeek: 200,
      weeksPerMonth: 4,
      otherAnnualIncomeYen: 0,
    })
    expect(errors.length).toBeGreaterThan(0)
  })

  it('正常な入力はエラーなし', () => {
    const errors = validateInput({
      hourlyWageYen: 1000,
      hoursPerWeek: 20,
      weeksPerMonth: 4.345,
      otherAnnualIncomeYen: 0,
    })
    expect(errors).toEqual([])
  })
})

describe('buildResultsCsv (文字化け対策)', () => {
  it('先頭にBOMを付与し、日本語ヘッダーを含むCSVを生成する', () => {
    const result = simulate({
      hourlyWageYen: 1200,
      hoursPerWeek: 20,
      weeksPerMonth: 4.345,
      otherAnnualIncomeYen: 0,
    }, 2026)
    const csv = buildResultsCsv(result)
    expect(csv.charCodeAt(0)).toBe(0xfeff) // BOM
    expect(csv).toContain('しきい値名')
    expect(csv).toContain('\r\n')
  })
})


describe('境界値', () => {
  const at = (otherAnnualIncomeYen: number) =>
    simulate({ hourlyWageYen: 1000, hoursPerWeek: 0, weeksPerMonth: 4, otherAnnualIncomeYen }, 2026).results
  const statusOf = (yen: number, id: string) => at(yen).find((r) => r.threshold.id === id)!.status

  it('130万円ちょうどは扶養の条件（未満）を満たさず超過になる', () => {
    expect(statusOf(1_299_999, 'social-130')).toBe('under')
    expect(statusOf(1_300_000, 'social-130')).toBe('over')
  })

  it('税の壁は金額ちょうどなら範囲内、1円超えると超過', () => {
    for (const [id, yen] of [['spouse-136', 1_360_000], ['income-tax', 1_780_000], ['spouse-207', 2_070_000]] as const) {
      expect(statusOf(yen, id)).toBe('under')
      expect(statusOf(yen + 1, id)).toBe('over')
    }
  })

  it('週あたり上限時間の目安で働いても、どの壁も超えない', () => {
    for (const hourlyWageYen of [951, 1000, 1163, 1250, 1300, 2083]) {
      for (const weeksPerMonth of [4, 4.345]) {
        const base = { hourlyWageYen, weeksPerMonth, otherAnnualIncomeYen: 0, hoursPerWeek: 0 }
        for (const r of simulate(base, 2026).results) {
          const again = simulate({ ...base, hoursPerWeek: r.maxWeeklyHoursToStayUnder! }, 2026)
          expect(again.results.find((x) => x.threshold.id === r.threshold.id)!.status).toBe('under')
        }
      }
    }
  })
})

describe('parseInputFromJsonText', () => {
  it('nullや数値でない値は日本語のエラーになる', () => {
    expect(() => parseInputFromJsonText('null')).toThrow('形式が不正')
    expect(() => parseInputFromJsonText('{"hourlyWageYen":"1000"}')).toThrow('形式が不正')
  })
})

describe('対象の年', () => {
  const input = { hourlyWageYen: 1200, hoursPerWeek: 20, weeksPerMonth: 4.345, otherAnnualIncomeYen: 0 }

  it('2026年分と2027年分で金額は同じで、住民税の課税年度が変わる', () => {
    const a = simulate(input, 2026)
    const b = simulate(input, 2027)
    expect(b.results.map((r) => r.thresholdYen)).toEqual(a.results.map((r) => r.thresholdYen))
    expect(b.results[0].threshold.description).toContain('2028年度')
  })

  it('初期表示の年は端末の日付で決まる', () => {
    expect(defaultIncomeYear(new Date(2026, 11, 31))).toBe(2026)
    expect(defaultIncomeYear(new Date(2027, 0, 1))).toBe(2027)
    expect(isAfterSupportedYears(new Date(2027, 11, 31))).toBe(false)
    expect(isAfterSupportedYears(new Date(2028, 0, 1))).toBe(true)
  })

  it('企業規模要件の説明が年で変わる', () => {
    expect(companySizeNote(2026)).not.toContain('36人')
    expect(companySizeNote(2027)).toContain('36人以上')
  })
})
