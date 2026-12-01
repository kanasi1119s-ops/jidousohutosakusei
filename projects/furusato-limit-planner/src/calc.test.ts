import { describe, expect, it } from 'vitest'
import { calculateLimit, limitFromResidentTax, validateLimitInput } from './calc'
import { defaultInput } from './storage'
import { buildDonationsCsv, escapeCsvField } from './csv'
import { daysUntilYearEnd, onestopMunicipalityCount, validateDonation, donationsOfYear } from './donations'
import { parseStateFromJsonText } from './storage'

describe('limitFromResidentTax', () => {
  it('所得割額23.55万円・所得税率10%で約6.1万円（公表目安表の年収500万円・独身と整合）', () => {
    expect(limitFromResidentTax(235_500, 10)).toBe(61_029)
  })
  it('所得割額0なら0円', () => {
    expect(limitFromResidentTax(0, 10)).toBe(0)
  })
  it('税率が高いほど上限は大きくなる', () => {
    expect(limitFromResidentTax(500_000, 23)).toBeGreaterThan(limitFromResidentTax(500_000, 20))
  })
})

describe('calculateLimit 目安モード', () => {
  it('年収500万円・独身は約6.1万円', () => {
    const r = calculateLimit({ ...defaultInput(), salaryYen: 5_000_000 })
    expect(r.estimated).toBe(true)
    expect(r.incomeTaxRatePercent).toBe(10)
    expect(r.limitYen).toBe(61_029)
    expect(r.safeLimitYen).toBe(48_800)
  })
  it('年収が高いほど上限が大きい', () => {
    const lo = calculateLimit({ ...defaultInput(), salaryYen: 4_000_000 }).limitYen
    const hi = calculateLimit({ ...defaultInput(), salaryYen: 8_000_000 }).limitYen
    expect(hi).toBeGreaterThan(lo)
  })
  it('配偶者・扶養がいると上限は下がる', () => {
    const single = calculateLimit({ ...defaultInput(), salaryYen: 6_000_000 }).limitYen
    const family = calculateLimit({ ...defaultInput(), salaryYen: 6_000_000, hasSpouse: true, specificDependents: 1 }).limitYen
    expect(family).toBeLessThan(single)
  })
  it('年収0は0円', () => {
    expect(calculateLimit({ ...defaultInput(), salaryYen: 0 }).limitYen).toBe(0)
  })
})

describe('calculateLimit 正確モード', () => {
  it('所得割額をそのまま使う', () => {
    const r = calculateLimit({ ...defaultInput(), mode: 'exact', residentIncomeTaxYen: 235_500, incomeTaxRatePercent: 10 })
    expect(r.limitYen).toBe(61_029)
    expect(r.estimated).toBe(false)
  })
})

describe('validateLimitInput', () => {
  it('負の年収・NaNはエラー', () => {
    expect(validateLimitInput({ ...defaultInput(), salaryYen: -1 }).length).toBeGreaterThan(0)
    expect(validateLimitInput({ ...defaultInput(), salaryYen: NaN }).length).toBeGreaterThan(0)
  })
  it('不正な税率はエラー', () => {
    expect(validateLimitInput({ ...defaultInput(), mode: 'exact', incomeTaxRatePercent: 7 }).length).toBe(1)
  })
})

describe('donations', () => {
  it('入力検証', () => {
    expect(validateDonation({ date: '2026-12-01', municipality: '札幌市', amountYen: 10000, method: 'onestop' })).toEqual([])
    expect(validateDonation({ date: '2026-13-45', municipality: '', amountYen: 0.5, method: 'onestop' }).length).toBe(3)
  })
  it('ワンストップの自治体数は重複を除いて数える', () => {
    const mk = (m: string, method: 'onestop' | 'tax-return') => ({ id: m + method, date: '2026-12-01', municipality: m, amountYen: 1, method })
    expect(onestopMunicipalityCount([mk('A', 'onestop'), mk('A', 'onestop'), mk('B', 'onestop'), mk('C', 'tax-return')])).toBe(2)
  })
  it('年末までの日数', () => {
    expect(daysUntilYearEnd(new Date(2026, 11, 1), 2026)).toBe(30)
    expect(daysUntilYearEnd(new Date(2027, 0, 5), 2026)).toBe(0)
  })
  it('年ごとの絞り込み', () => {
    const l = [
      { id: '1', date: '2025-12-31', municipality: 'A', amountYen: 1, method: 'onestop' as const },
      { id: '2', date: '2026-01-01', municipality: 'B', amountYen: 1, method: 'onestop' as const },
    ]
    expect(donationsOfYear(l, 2026).map((d) => d.id)).toEqual(['2'])
  })
})

describe('csv', () => {
  it('BOM付きで日本語ヘッダー、数式インジェクションを無害化', () => {
    const csv = buildDonationsCsv([{ id: '1', date: '2026-12-01', municipality: '=cmd|"x"', amountYen: 10000, method: 'onestop' }])
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('寄附日,自治体名,寄附金額(円),申請方法')
    expect(csv).toContain(`"'=cmd|""x"""`)
  })
  it('エスケープ', () => {
    expect(escapeCsvField('a,b')).toBe('"a,b"')
    expect(escapeCsvField('普通')).toBe('普通')
  })
})

describe('import', () => {
  it('BOM付きJSONも読める', () => {
    const s = parseStateFromJsonText('﻿' + JSON.stringify({ year: 2026, input: { salaryYen: 4000000 }, donations: [] }))
    expect(s.input.salaryYen).toBe(4_000_000)
  })
  it('不正な形式は例外', () => {
    expect(() => parseStateFromJsonText('not json')).toThrow()
    expect(() => parseStateFromJsonText(JSON.stringify({ input: { salaryYen: 'x' } }))).toThrow()
    expect(() => parseStateFromJsonText(JSON.stringify({ donations: [{ date: 1 }] }))).toThrow()
  })
})
