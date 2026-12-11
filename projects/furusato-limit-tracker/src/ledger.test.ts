import { describe, expect, it } from 'vitest'
import { isValidDate, mergeDonations, summarize, validateDonation, type Donation } from './ledger'

const d = (date: string, name: string, amount: number, oneStop = false): Donation => ({
  id: `${date}-${name}`,
  date,
  municipality: name,
  amountYen: amount,
  oneStop,
})

describe('summarize', () => {
  it('年ごとに集計し残り枠を出す', () => {
    const s = summarize([d('2026-03-01', 'A市', 20000), d('2025-12-31', 'B町', 99999), d('2026-12-31', 'C村', 10000)], 2026, 50000)
    expect(s.totalYen).toBe(30000)
    expect(s.remainingYen).toBe(20000)
    expect(s.overYen).toBe(0)
  })
  it('上限超過を検出する', () => {
    const s = summarize([d('2026-01-01', 'A市', 60000)], 2026, 50000)
    expect(s.overYen).toBe(10000)
    expect(s.remainingYen).toBe(0)
  })
  it('上限未算出なら残り枠は null', () => {
    expect(summarize([], 2026, null).remainingYen).toBeNull()
  })
  it('ワンストップは自治体の重複を数えず、6自治体以上で警告', () => {
    const five = ['A', 'B', 'C', 'D', 'E'].map((n, i) => d(`2026-01-0${i + 1}`, `${n}市`, 10000, true))
    five.push(d('2026-02-01', 'Ａ市', 10000, true)) // 全角Ａは正規化されて同一扱い
    expect(summarize(five, 2026, null).oneStopMunicipalities).toBe(5)
    expect(summarize(five, 2026, null).oneStopExceeded).toBe(false)
    five.push(d('2026-03-01', 'F市', 10000, true))
    expect(summarize(five, 2026, null).oneStopExceeded).toBe(true)
  })
})

describe('validation', () => {
  it('存在しない日付を拒否', () => {
    expect(isValidDate('2026-02-30')).toBe(false)
    expect(isValidDate('2026-12-31')).toBe(true)
    expect(isValidDate('2026/12/31')).toBe(false)
  })
  it('金額・名称の検証', () => {
    expect(validateDonation({ date: '2026-01-01', municipality: 'A市', amountYen: 500 })).not.toBeNull()
    expect(validateDonation({ date: '2026-01-01', municipality: '  ', amountYen: 5000 })).not.toBeNull()
    expect(validateDonation({ date: '2026-01-01', municipality: 'A市', amountYen: NaN })).not.toBeNull()
    expect(validateDonation({ date: '2026-01-01', municipality: 'A市', amountYen: 5000 })).toBeNull()
  })
})

describe('mergeDonations', () => {
  it('同じ内容の再読込は追加されない', () => {
    const a = [d('2026-01-01', 'A市', 10000), d('2026-01-01', 'A市', 10000)]
    const r = mergeDonations(a, a.map((x) => ({ ...x, id: 'n' + x.id })))
    expect(r.added).toHaveLength(0)
    expect(r.skipped).toBe(2)
  })
  it('既存より多い同一行は超過分だけ追加される', () => {
    const r = mergeDonations([d('2026-01-01', 'A市', 10000)], [d('2026-01-01', 'A市', 10000), d('2026-01-01', 'A市', 10000)])
    expect(r.added).toHaveLength(1)
  })
})
