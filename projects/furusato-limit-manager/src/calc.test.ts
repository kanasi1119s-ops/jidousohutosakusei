import { describe, it, expect } from 'vitest'
import { calcLimit, salaryDeduction, validateLimitInput, DEFAULT_LIMIT_INPUT } from './calc'
import { parseYen, summarize, daysUntilYearEnd, validateDonation, type Donation } from './donations'
import { buildDonationsCsv, escapeCsvField } from './csv'
import { parseAppData, defaultData } from './storage'

const base = DEFAULT_LIMIT_INPUT
const limit = (salaryYen: number, extra = {}) => calcLimit({ ...base, salaryYen, ...extra }).limitYen

describe('給与所得控除', () => {
  it('最低保障65万円と各区分の境界', () => {
    expect(salaryDeduction(1_000_000)).toBe(650_000)
    expect(salaryDeduction(1_900_000)).toBe(650_000)
    expect(salaryDeduction(3_600_000)).toBe(1_160_000)
    expect(salaryDeduction(6_000_000)).toBe(1_640_000)
    expect(salaryDeduction(10_000_000)).toBe(1_950_000)
  })
})

describe('控除上限額（単身・給与のみ。公表されている目安表と±1,000円）', () => {
  const table: [number, number][] = [
    [3_000_000, 28_000],
    [4_000_000, 42_000],
    [5_000_000, 61_000],
    [6_000_000, 77_000],
    [7_000_000, 108_000],
    [8_000_000, 129_000],
    [10_000_000, 176_000],
  ]
  for (const [s, expected] of table) {
    it(`${s}円 → 約${expected}円`, () => {
      expect(Math.abs(limit(s) - expected)).toBeLessThanOrEqual(1000)
    })
  }
  it('収入が低く住民税がかからなければ0円', () => {
    expect(limit(1_000_000)).toBe(0)
    expect(limit(0)).toBe(0)
  })
  it('収入が増えると上限は単調に増加する', () => {
    let prev = -1
    for (let s = 0; s <= 20_000_000; s += 250_000) {
      const v = limit(s)
      expect(v).toBeGreaterThanOrEqual(prev)
      prev = v
    }
  })
  it('配偶者控除・扶養親族があると上限が下がる', () => {
    expect(limit(6_000_000, { spouse: 'eligible' })).toBeLessThan(limit(6_000_000))
    expect(limit(6_000_000, { dependents19to22: 1 })).toBeLessThan(limit(6_000_000))
  })
  it('結果は1,000円単位で、安全側は90%以下', () => {
    const r = calcLimit({ ...base, salaryYen: 5_432_100 })
    expect(r.limitYen % 1000).toBe(0)
    expect(r.safeLimitYen).toBeLessThanOrEqual(r.limitYen * 0.9)
  })
})

describe('入力検証', () => {
  it('負数・過大・非整数人数を拒否', () => {
    expect(validateLimitInput({ ...base, salaryYen: -1 }).length).toBe(1)
    expect(validateLimitInput({ ...base, salaryYen: 30_000_000 }).length).toBe(1)
    expect(validateLimitInput({ ...base, salaryYen: NaN }).length).toBe(1)
    expect(validateLimitInput({ ...base, dependents16to18: 1.5 }).length).toBe(1)
    expect(validateLimitInput(base)).toEqual([])
  })
  it('全角数字・カンマ・円を金額として解釈', () => {
    expect(parseYen('６，０００，０００円')).toBe(6_000_000)
    expect(parseYen('1,234')).toBe(1234)
    expect(parseYen('abc')).toBeNaN()
    expect(parseYen('')).toBeNaN()
    expect(parseYen('-5')).toBeNaN()
  })
  it('寄附の検証', () => {
    const ok = { date: '2026-12-01', municipality: '北海道', amountYen: 10000, method: 'onestop' as const }
    expect(validateDonation(ok)).toEqual([])
    expect(validateDonation({ ...ok, municipality: ' ' }).length).toBe(1)
    expect(validateDonation({ ...ok, amountYen: 0 }).length).toBe(1)
    expect(validateDonation({ ...ok, date: '' }).length).toBe(1)
    expect(validateDonation({ ...ok, date: '2026-02-30' }).length).toBe(1)
    expect(validateDonation({ ...ok, date: '2028-02-29' })).toEqual([])
  })
})

describe('集計', () => {
  const mk = (date: string, name: string, amountYen: number, method: Donation['method']): Donation => ({
    id: name + date,
    date,
    municipality: name,
    amountYen,
    method,
  })
  it('年ごとに集計し、ワンストップは自治体の重複を数えない', () => {
    const list = [
      mk('2026-05-01', 'A市', 10000, 'onestop'),
      mk('2026-06-01', 'A市', 10000, 'onestop'),
      mk('2026-07-01', 'B町', 5000, 'kakutei'),
      mk('2025-12-31', 'C村', 99999, 'onestop'),
    ]
    const s = summarize(list, 50000, 2026)
    expect(s.totalYen).toBe(25000)
    expect(s.remainingYen).toBe(25000)
    expect(s.onestopMunicipalities).toBe(1)
    expect(s.onestopOverLimit).toBe(false)
  })
  it('6自治体で超過警告', () => {
    const list = ['A', 'B', 'C', 'D', 'E', 'F'].map((n) => mk('2026-01-01', n, 1000, 'onestop'))
    expect(summarize(list, 100000, 2026).onestopOverLimit).toBe(true)
  })
  it('年末までの日数', () => {
    expect(daysUntilYearEnd(new Date(2026, 11, 9))).toBe(22)
    expect(daysUntilYearEnd(new Date(2026, 11, 31))).toBe(0)
  })
})

describe('CSVとインポート', () => {
  it('BOM付きで日本語ヘッダーを含み、数式注入を無害化', () => {
    const csv = buildDonationsCsv([
      { id: '1', date: '2026-12-01', municipality: '=cmd', amountYen: 1000, method: 'kakutei' },
    ])
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('寄附日,自治体名,寄附額(円),申請方法')
    expect(csv).toContain("'=cmd")
    expect(escapeCsvField('a,b')).toBe('"a,b"')
  })
  it('JSON往復とBOM付きJSONの読込、不正データの拒否', () => {
    const d = defaultData()
    d.donations.push({ id: 'x', date: '2026-12-01', municipality: '京都市', amountYen: 20000, method: 'onestop' })
    const back = parseAppData('﻿' + JSON.stringify(d))
    expect(back.donations[0].municipality).toBe('京都市')
    expect(() => parseAppData('{bad')).toThrow()
    expect(() => parseAppData(JSON.stringify({ donations: [{ date: 'x', municipality: '', amountYen: -1, method: 'z' }] }))).toThrow()
    expect(() => parseAppData(JSON.stringify({ input: { salaryYen: -5 } }))).toThrow()
  })
})
