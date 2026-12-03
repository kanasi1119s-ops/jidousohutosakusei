import { describe, it, expect } from 'vitest'
import { summarize, validateDonation, daysUntil, isValidDateText, type Donation } from './donations'
import { buildDonationsCsv, stripBom } from './csv'
import { parseStateJsonText, stateToJsonText, defaultState, sanitizeState } from './storage'

const d = (o: Partial<Donation>): Donation => ({
  id: Math.random().toString(),
  date: '2026-11-01',
  municipality: 'A町',
  amountYen: 10000,
  note: '',
  oneStopSent: false,
  ...o,
})

describe('寄附集計', () => {
  it('合計・自治体数・残り枠', () => {
    const s = summarize([d({}), d({ municipality: 'Ａ町', amountYen: 5000 }), d({ municipality: 'B村' })], 30000)
    expect(s.totalYen).toBe(25000)
    expect(s.municipalityCount).toBe(2) // 全角Ａと半角Aは同一視
    expect(s.remainingYen).toBe(5000)
    expect(s.overLimit).toBe(false)
  })
  it('対象年以外は集計から除外', () => {
    const s = summarize([d({ date: '2025-12-31' }), d({})], null)
    expect(s.totalYen).toBe(10000)
    expect(s.otherYearCount).toBe(1)
    expect(s.remainingYen).toBeNull()
  })
  it('6自治体でワンストップ特例の上限超過を警告', () => {
    const list = ['a', 'b', 'c', 'd', 'e', 'f'].map((m) => d({ municipality: m }))
    expect(summarize(list, 999999).exceedsOneStop).toBe(true)
    expect(summarize(list.slice(0, 5), 999999).exceedsOneStop).toBe(false)
  })
  it('上限超過を検出', () => {
    expect(summarize([d({ amountYen: 50000 })], 40000).overLimit).toBe(true)
  })
  it('未送付自治体数: 同一自治体に未送付が1件でもあれば未完了', () => {
    const s = summarize([d({ oneStopSent: true }), d({ oneStopSent: false })], null)
    expect(s.oneStopPendingCount).toBe(1)
  })
})

describe('検証', () => {
  it('不正な日付・金額・自治体名', () => {
    expect(isValidDateText('2026-02-30')).toBe(false)
    expect(isValidDateText('2026-12-31')).toBe(true)
    expect(validateDonation({ date: 'x', municipality: '', amountYen: 0 }).length).toBe(3)
    expect(validateDonation({ date: '2026-12-01', municipality: 'A', amountYen: 1000 })).toEqual([])
  })
  it('日数計算', () => {
    expect(daysUntil(new Date(2026, 11, 3, 23, 59), '2026-12-31')).toBe(28)
    expect(daysUntil(new Date(2026, 11, 31), '2026-12-31')).toBe(0)
    expect(daysUntil(new Date(2027, 0, 1), '2026-12-31')).toBe(-1)
  })
})

describe('CSV・JSON', () => {
  it('CSVはBOM付きで日本語・数式始まりを無害化', () => {
    const csv = buildDonationsCsv([d({ municipality: '北海道上士幌町', note: '=SUM(A1)' })], null)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('寄附日')
    expect(csv).toContain("'=SUM(A1)")
    expect(stripBom(csv).startsWith('寄附日')).toBe(true)
  })
  it('JSONの往復', () => {
    const s = defaultState()
    s.donations.push(d({ municipality: '東京都' }))
    const back = parseStateJsonText(stateToJsonText(s))
    expect(back.donations[0].municipality).toBe('東京都')
    expect(back.input.salaryYen).toBe(s.input.salaryYen)
  })
  it('他アプリのJSON・壊れたJSONは拒否、不正な寄附行は除外', () => {
    expect(() => parseStateJsonText('{"a":1}')).toThrow()
    expect(() => parseStateJsonText('not json')).toThrow()
    const s = sanitizeState({ input: {}, donations: [{ date: 'bad', municipality: 'x', amountYen: 1 }, null] })
    expect(s.donations).toEqual([])
  })
})
