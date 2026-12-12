import { describe, it, expect } from 'vitest'
import { simulate, validateInput, type SimInput } from './calc'
import { parseNumber } from './parse'
import { buildCsv, csvFileName } from './csv'
import { parseJsonText } from './storage'

const base: SimInput = { initialYen: 0, monthlyTsumitateYen: 30000, monthlyGrowthYen: 0, years: 20, annualReturnPct: 0 }

describe('simulate', () => {
  it('利回り0%なら評価額=元本', () => {
    const r = simulate(base)
    expect(r.finalPrincipalYen).toBe(30000 * 12 * 20)
    expect(r.finalValueYen).toBeCloseTo(r.finalPrincipalYen, 3)
    expect(r.taxSavedYen).toBe(0)
    expect(r.rows).toHaveLength(20)
  })
  it('年利の月複利換算で1年後に年利と一致する（初期一括のみ）', () => {
    const r = simulate({ ...base, initialYen: 1_000_000, monthlyTsumitateYen: 0, years: 1, annualReturnPct: 5 })
    expect(r.finalValueYen).toBeCloseTo(1_050_000, 2)
  })
  it('つみたて枠の年間上限120万円を超える分は除外される', () => {
    const r = simulate({ ...base, monthlyTsumitateYen: 200000, years: 1 })
    expect(r.finalPrincipalYen).toBe(1_200_000)
    expect(r.excludedYen).toBe(1_200_000)
    expect(r.warnings.length).toBe(1)
  })
  it('生涯投資枠1800万円・成長投資枠1200万円で頭打ちになる', () => {
    const r = simulate({ ...base, monthlyTsumitateYen: 100000, monthlyGrowthYen: 200000, years: 30 })
    expect(r.finalPrincipalYen).toBe(18_000_000)
  })
  it('成長投資枠の生涯上限1200万円を超えない', () => {
    const r = simulate({ ...base, monthlyTsumitateYen: 0, monthlyGrowthYen: 200000, years: 10 })
    expect(r.finalPrincipalYen).toBe(12_000_000)
  })
  it('プラス運用なら非課税メリットは運用益の20.315%', () => {
    const r = simulate({ ...base, annualReturnPct: 4 })
    expect(r.taxSavedYen).toBeCloseTo(r.finalGainYen * 0.20315, 3)
  })
  it('マイナス運用では税メリットは0', () => {
    const r = simulate({ ...base, annualReturnPct: -5 })
    expect(r.taxSavedYen).toBe(0)
  })
})

describe('validateInput / parse', () => {
  it('不正値を検出する', () => {
    expect(validateInput({ ...base, years: 0 }).length).toBe(1)
    expect(validateInput({ ...base, years: 1.5 }).length).toBe(1)
    expect(validateInput({ ...base, monthlyTsumitateYen: -1 }).length).toBe(1)
    expect(validateInput({ ...base, annualReturnPct: NaN }).length).toBe(1)
    expect(validateInput(base)).toEqual([])
  })
  it('全角数字・カンマ・円を解釈する', () => {
    expect(parseNumber('３０，０００円')).toBe(30000)
    expect(parseNumber('３．５％')).toBe(3.5)
    expect(parseNumber('−5')).toBe(-5)
    expect(parseNumber('abc')).toBeNaN()
    expect(parseNumber('')).toBeNaN()
  })
})

describe('csv / json', () => {
  it('CSVはBOM付きで日本語ヘッダーを含む', () => {
    const csv = buildCsv(simulate({ ...base, years: 2 }))
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('年目,元本(円),評価額(円),運用益(円)')
    expect(csvFileName(new Date(2026, 11, 12))).toBe('nisa-simulation-2026-12-12.csv')
  })
  it('JSONインポートはBOMを許容し、不正形式は拒否する', () => {
    expect(parseJsonText('﻿' + JSON.stringify(base))).toEqual(base)
    expect(() => parseJsonText('{"years":"a"}')).toThrow()
  })
})
