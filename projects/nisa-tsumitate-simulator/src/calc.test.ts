import { describe, it, expect } from 'vitest'
import { simulate, validateInput, requiredMonthly, parseJpNumber, monthlyRate, NISA_ANNUAL_LIMIT_YEN } from './calc'
import { buildCsv, csvFileName } from './csv'
import { parseInputFromJsonText } from './storage'

const base = { monthlyYen: 30000, initialYen: 0, annualRatePct: 3, years: 20 }

describe('simulate', () => {
  it('利回り0%なら評価額=元本', () => {
    const r = simulate({ ...base, annualRatePct: 0 })
    expect(r.valueYen).toBeCloseTo(30000 * 240, 6)
    expect(r.gainYen).toBeCloseTo(0, 6)
    expect(r.taxableAccountTaxYen).toBe(0)
  })
  it('1年・年利12%・月利複利で年末評価額が閉形式と一致', () => {
    const r = simulate({ monthlyYen: 10000, initialYen: 0, annualRatePct: 12, years: 1 })
    const rm = monthlyRate(12)
    const expected = (10000 * ((Math.pow(1 + rm, 12) - 1) / rm)) * (1 + rm)
    expect(r.valueYen).toBeCloseTo(expected, 4)
    expect(r.rows).toHaveLength(1)
  })
  it('年間枠超過・生涯枠超過を判定する', () => {
    const r = simulate({ monthlyYen: 300001, initialYen: 0, annualRatePct: 3, years: 10 })
    expect(r.exceedsAnnualLimit).toBe(true)
    expect(r.exceedsLifetimeLimit).toBe(true)
    expect(r.lifetimeLimitReachedYear).toBe(5)
    expect(simulate(base).exceedsAnnualLimit).toBe(false)
    expect(NISA_ANNUAL_LIMIT_YEN).toBe(3_600_000)
  })
  it('税額は運用益×20.315%', () => {
    const r = simulate(base)
    expect(r.taxableAccountTaxYen).toBeCloseTo(r.gainYen * 0.20315, 6)
  })
  it('マイナス利回りでは税額0', () => {
    expect(simulate({ ...base, annualRatePct: -5 }).taxableAccountTaxYen).toBe(0)
  })
})

describe('requiredMonthly', () => {
  it('逆算した積立額で目標に到達する', () => {
    const m = requiredMonthly(10_000_000, 0, 3, 20)
    expect(simulate({ monthlyYen: m, initialYen: 0, annualRatePct: 3, years: 20 }).valueYen).toBeGreaterThanOrEqual(10_000_000)
    expect(simulate({ monthlyYen: m - 1, initialYen: 0, annualRatePct: 3, years: 20 }).valueYen).toBeLessThan(10_000_000)
  })
  it('初期投資だけで目標達成なら0', () => {
    expect(requiredMonthly(1_000_000, 5_000_000, 3, 10)).toBe(0)
  })
  it('利回り0%でも計算できる', () => {
    expect(requiredMonthly(1_200_000, 0, 0, 10)).toBe(10000)
  })
})

describe('validateInput / parseJpNumber', () => {
  it('正常値はエラーなし', () => expect(validateInput(base)).toEqual([]))
  it('NaN・負数・範囲外を検出', () => {
    expect(validateInput({ ...base, monthlyYen: NaN })).toHaveLength(1)
    expect(validateInput({ ...base, monthlyYen: -1 })[0]).toContain('0以上')
    expect(validateInput({ ...base, years: 0 })[0]).toContain('1〜60')
    expect(validateInput({ ...base, years: 2.5 })[0]).toContain('整数')
    expect(validateInput({ ...base, annualRatePct: 99 })[0]).toContain('-50〜50')
    expect(validateInput({ ...base, monthlyYen: 0, initialYen: 0 })[0]).toContain('どちらか')
  })
  it('全角数字・カンマ・円を解釈', () => {
    expect(parseJpNumber('３０，０００円')).toBe(30000)
    expect(parseJpNumber('３．５％')).toBe(3.5)
    expect(parseJpNumber('－2')).toBe(-2)
    expect(Number.isNaN(parseJpNumber('abc'))).toBe(true)
    expect(Number.isNaN(parseJpNumber(''))).toBe(true)
  })
})

describe('csv / json', () => {
  it('CSVはBOM付きで日本語ヘッダー、ファイル名は英数字', () => {
    const csv = buildCsv(simulate(base))
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('経過年数')
    expect(csv.trim().split('\r\n')).toHaveLength(21)
    expect(csvFileName(new Date(2026, 11, 4))).toBe('nisa-simulation-2026-12-04.csv')
  })
  it('JSONインポートはBOMを許容し不正形式を拒否', () => {
    expect(parseInputFromJsonText('﻿' + JSON.stringify(base))).toEqual(base)
    expect(() => parseInputFromJsonText('{')).toThrow()
    expect(() => parseInputFromJsonText('{"monthlyYen":"1"}')).toThrow('形式が不正')
    expect(() => parseInputFromJsonText('null')).toThrow('形式が不正')
  })
})
