import { describe, expect, it } from 'vitest'
import { compare, purchaseTaxNational, salesTaxNational, taxableBase, validateInput, type TaxInput } from './calc'
import { parseYen } from './numparse'
import { buildCompareCsv } from './csv'
import { parseInputFromJsonText, sanitizeInput } from './storage'

const base: TaxInput = {
  period: 'ind-2027',
  fromExempt: true,
  baseSalesYen: 5_000_000,
  sales10Yen: 8_800_000,
  sales8Yen: 0,
  purchases10Yen: 2_200_000,
  purchases8Yen: 0,
  simplifiedCategory: 5,
}

function m(r: ReturnType<typeof compare>, id: string) {
  return r.methods.find((x) => x.id === id)!
}

describe('基礎計算', () => {
  it('税込→税抜課税標準額は千円未満切捨て', () => {
    expect(taxableBase(8_800_000, 10)).toBe(8_000_000)
    expect(taxableBase(1_100_999, 10)).toBe(1_000_000)
    expect(taxableBase(1_080_000, 8)).toBe(1_000_000)
  })
  it('売上税額・仕入税額（国税部分）', () => {
    expect(salesTaxNational(8_000_000, 0)).toBe(624_000)
    expect(salesTaxNational(0, 1_000_000)).toBe(62_400)
    expect(purchaseTaxNational(2_200_000, 0)).toBe(156_000)
    expect(purchaseTaxNational(0, 1_080_000)).toBe(62_400)
  })
})

describe('4方式の比較（令和9年分・免税事業者から登録）', () => {
  const r = compare(base)
  it('本則課税: 売上税額−仕入税額（国税+地方で売上10%相当）', () => {
    const s = m(r, 'standard')
    expect(s.nationalYen).toBe(468_000)
    expect(s.localYen).toBe(132_000)
    expect(s.totalYen).toBe(600_000)
  })
  it('簡易課税（第5種50%）', () => {
    const s = m(r, 'simplified')
    expect(s.eligible).toBe(true)
    expect(s.totalYen).toBe(400_000)
  })
  it('2割特例は令和9年分では対象外', () => {
    expect(m(r, 'two-wari').eligible).toBe(false)
  })
  it('3割特例は対象で売上税額の3割（合計で売上消費税の3割）', () => {
    const s = m(r, 'three-wari')
    expect(s.eligible).toBe(true)
    expect(s.nationalYen).toBe(187_200)
    expect(s.localYen).toBe(52_800)
    expect(s.totalYen).toBe(240_000)
  })
  it('最小は適用可能な方式から選ばれる', () => {
    expect(r.cheapestId).toBe('three-wari')
  })
})

describe('適用可否', () => {
  it('令和8年分（個人）は2割特例のみ対象', () => {
    const r = compare({ ...base, period: 'ind-2026' })
    expect(m(r, 'two-wari').eligible).toBe(true)
    expect(m(r, 'two-wari').totalYen).toBe(160_000)
    expect(m(r, 'three-wari').eligible).toBe(false)
    expect(r.cheapestId).toBe('two-wari')
  })
  it('免税事業者からの登録でなければ2割・3割は対象外', () => {
    const r = compare({ ...base, fromExempt: false })
    expect(m(r, 'two-wari').eligible).toBe(false)
    expect(m(r, 'three-wari').eligible).toBe(false)
  })
  it('法人は3割特例の対象外、2026/10以降開始の期間は2割特例も対象外', () => {
    expect(m(compare({ ...base, period: 'corp-from-2026-10' }), 'three-wari').eligible).toBe(false)
    expect(m(compare({ ...base, period: 'corp-from-2026-10' }), 'two-wari').eligible).toBe(false)
    expect(m(compare({ ...base, period: 'corp-before-2026-10' }), 'two-wari').eligible).toBe(true)
  })
  it('基準期間5,000万円超は簡易課税不可（ちょうど5,000万円は可）', () => {
    expect(m(compare({ ...base, baseSalesYen: 50_000_001 }), 'simplified').eligible).toBe(false)
    expect(m(compare({ ...base, baseSalesYen: 50_000_000 }), 'simplified').eligible).toBe(true)
  })
  it('仕入が多いと本則課税が最小になりうる', () => {
    const r = compare({ ...base, fromExempt: false, purchases10Yen: 8_000_000 })
    expect(r.cheapestId).toBe('standard')
  })
})

describe('境界値・端数', () => {
  it('売上ゼロは納付ゼロ', () => {
    const r = compare({ ...base, sales10Yen: 0, purchases10Yen: 0 })
    for (const x of r.methods) expect(x.totalYen).toBe(0)
  })
  it('仕入超過は還付（負の値）になる', () => {
    const r = compare({ ...base, purchases10Yen: 11_000_000 })
    expect(m(r, 'standard').totalYen).toBeLessThan(0)
  })
  it('国税の納付税額は100円未満切捨て', () => {
    const r = compare({ ...base, sales10Yen: 1_234_567, purchases10Yen: 0 })
    expect(m(r, 'standard').nationalYen % 100).toBe(0)
    expect(m(r, 'standard').localYen % 100).toBe(0)
  })
  it('巨大な金額でも精度を失わない', () => {
    const r = compare({ ...base, sales10Yen: 9_000_000_000_000, purchases10Yen: 0, baseSalesYen: 0 })
    expect(Number.isSafeInteger(m(r, 'standard').totalYen)).toBe(true)
    expect(m(r, 'standard').totalYen).toBeGreaterThan(800_000_000_000)
  })
})

describe('入力検証・パース', () => {
  it('負数・非数・上限超過・不正な選択肢を検出', () => {
    expect(validateInput({ ...base, sales10Yen: -1 }).length).toBe(1)
    expect(validateInput({ ...base, sales8Yen: NaN }).length).toBe(1)
    expect(validateInput({ ...base, purchases8Yen: 1e15 }).length).toBe(1)
    expect(validateInput({ ...base, period: 'x' as never }).length).toBe(1)
    expect(validateInput(base)).toEqual([])
  })
  it('全角数字・カンマ・円記号を許容', () => {
    expect(parseYen('１２３，４５６')).toBe(123456)
    expect(parseYen('¥1,000円')).toBe(1000)
    expect(parseYen('')).toBe(0)
    expect(parseYen('abc')).toBeNaN()
    expect(parseYen('1.5')).toBeNaN()
    expect(parseYen('-５')).toBe(-5)
  })
})

describe('CSV・JSON', () => {
  it('CSVはBOM付きで日本語ヘッダーを含む', () => {
    const csv = buildCompareCsv(compare(base))
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('方式,適用可否')
    expect(csv).toContain('3割特例,適用可,187200,52800,240000,○')
  })
  it('JSON往復とBOM付きJSON', () => {
    const text = JSON.stringify(base)
    expect(parseInputFromJsonText(text)).toEqual(base)
    expect(parseInputFromJsonText('\uFEFF' + text)).toEqual(base)
  })
  it('不正なJSONは分かりやすいエラー', () => {
    expect(() => parseInputFromJsonText('{oops')).toThrow('JSON')
    expect(() => parseInputFromJsonText('[]')).toThrow('形式')
    expect(() => sanitizeInput({ ...base, period: 'zzz' })).toThrow('period')
    expect(() => sanitizeInput({ ...base, sales10Yen: '1' })).toThrow('sales10Yen')
  })
  it('__proto__ 等の余計なキーは取り込まない', () => {
    const o = JSON.parse('{"__proto__":{"x":1},"period":"ind-2027","fromExempt":true,"baseSalesYen":0,"sales10Yen":0,"sales8Yen":0,"purchases10Yen":0,"purchases8Yen":0,"simplifiedCategory":1,"extra":1}')
    const s = sanitizeInput(o) as unknown as Record<string, unknown>
    expect(s.extra).toBeUndefined()
    expect(({} as Record<string, unknown>).x).toBeUndefined()
  })
})
