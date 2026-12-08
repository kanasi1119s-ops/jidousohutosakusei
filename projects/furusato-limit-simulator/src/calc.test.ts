import { describe, it, expect } from 'vitest'
import { simulate, validateInput, salaryIncomeDeduction, incomeTaxRate, referenceTable, DEFAULT_INPUT } from './calc'
import { parseNumberText } from './parse'
import { buildResultsCsv } from './csv'
import { parseInputFromJsonText } from './storage'

const base = DEFAULT_INPUT

describe('控除上限額の目安（一般に公表されている早見表の水準と一致）', () => {
  it.each([
    [3_000_000, 'none', 0, 28_000],
    [5_000_000, 'none', 0, 61_000],
    [5_000_000, 'deduct', 0, 49_000],
    [7_000_000, 'none', 0, 108_000],
  ] as const)('年収%d・配偶者%s・扶養%d人 → %d円', (salary, spouse, dep, expected) => {
    expect(simulate({ ...base, salaryYen: salary, spouse, dependentsGeneral: dep }).limitRoundedYen).toBe(expected)
  })
  it('年収1000万円・独身は17万円台', () => {
    const v = simulate({ ...base, salaryYen: 10_000_000 }).limitRoundedYen
    expect(v).toBeGreaterThan(170_000)
    expect(v).toBeLessThan(180_000)
  })
})

describe('性質', () => {
  it('年収0なら上限0', () => {
    expect(simulate({ ...base, salaryYen: 0 }).limitRoundedYen).toBe(0)
  })
  it('扶養が増えると上限は下がる', () => {
    const a = simulate({ ...base, salaryYen: 6_000_000 }).limitRoundedYen
    const b = simulate({ ...base, salaryYen: 6_000_000, dependentsSpecial: 1 }).limitRoundedYen
    expect(b).toBeLessThan(a)
  })
  it('年収が増えると上限は単調に増える', () => {
    const t = referenceTable(base).map((r) => r.limitRoundedYen)
    for (let i = 1; i < t.length; i++) expect(t[i]).toBeGreaterThan(t[i - 1])
  })
  it('寄附済みが上限を超えると警告・残り枠0', () => {
    const r = simulate({ ...base, salaryYen: 5_000_000, donatedYen: 100_000 })
    expect(r.overLimit).toBe(true)
    expect(r.remainingYen).toBe(0)
  })
  it('寄附済み額ぶん残り枠が減る', () => {
    const r = simulate({ ...base, salaryYen: 5_000_000, donatedYen: 20_000 })
    expect(r.remainingYen).toBe(41_000)
    expect(r.selfBurdenYen).toBe(2000)
  })
  it('給与所得控除・税率の境界', () => {
    expect(salaryIncomeDeduction(1_900_000)).toBe(650_000)
    expect(salaryIncomeDeduction(3_600_000)).toBe(1_160_000)
    expect(salaryIncomeDeduction(10_000_000)).toBe(1_950_000)
    expect(incomeTaxRate(1_950_000)).toBe(0.05)
    expect(incomeTaxRate(1_951_000)).toBe(0.1)
  })
})

describe('入力検証・変換', () => {
  it('不正値を検出する', () => {
    expect(validateInput({ ...base, salaryYen: -1 }).length).toBeGreaterThan(0)
    expect(validateInput({ ...base, salaryYen: NaN }).length).toBeGreaterThan(0)
    expect(validateInput({ ...base, dependentsGeneral: 1.5 }).length).toBeGreaterThan(0)
    expect(validateInput(base)).toEqual([])
  })
  it('全角・カンマ・万・円を解釈する', () => {
    expect(parseNumberText('５００万')).toBe(5_000_000)
    expect(parseNumberText('5,000,000円')).toBe(5_000_000)
    expect(parseNumberText('１２．５万')).toBe(125_000)
    expect(parseNumberText('1.5')).toBe(1.5)
    expect(Number.isNaN(parseNumberText('abc'))).toBe(true)
    expect(Number.isNaN(parseNumberText('-5'))).toBe(true)
  })
  it('JSONインポートはBOMを許容し、不正内容は拒否する', () => {
    const ok = parseInputFromJsonText('﻿' + JSON.stringify({ salaryYen: 6_000_000 }))
    expect(ok.salaryYen).toBe(6_000_000)
    expect(() => parseInputFromJsonText(JSON.stringify({ salaryYen: 'x' }))).toThrow()
    expect(() => parseInputFromJsonText('null')).toThrow()
  })
  it('CSVはBOM付きで日本語を含む', () => {
    const csv = buildResultsCsv(base, simulate(base))
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('控除上限額の目安(円)')
  })
})
