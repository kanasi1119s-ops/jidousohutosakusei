import { describe, expect, it } from 'vitest'
import { buildDonationsCsv, buildDonationsCsvBlob, csvFileName, parseCsv, parseDonationsCsv } from './csv'
import type { Donation } from './ledger'
import { coerceState, defaultState, parseStateJson } from './storage'

const sample: Donation[] = [
  { id: '1', date: '2026-11-03', municipality: '北海道 札幌市', amountYen: 30000, oneStop: true },
  { id: '2', date: '2026-12-01', municipality: '"引用,符"市', amountYen: 12345, oneStop: false },
]

describe('CSV', () => {
  it('BOM付きUTF-8で始まる', () => {
    const buf = new TextEncoder().encode(buildDonationsCsv(sample))
    expect([...buf.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  })
  it('Blob の type に charset=utf-8 が付く', () => {
    expect(buildDonationsCsvBlob(sample).type).toBe('text/csv;charset=utf-8')
  })
  it('往復しても内容が変わらない（日本語・引用符・カンマ）', () => {
    const back = parseDonationsCsv(buildDonationsCsv(sample))
    expect(back.map(({ id: _id, ...rest }) => rest)).toEqual(sample.map(({ id: _id, ...rest }) => rest))
  })
  it('ファイル名は英数字のみ', () => {
    expect(csvFileName(new Date(2026, 11, 11))).toBe('furusato-donations-2026-12-11.csv')
  })
  it('数式として解釈される自治体名は無害化され、読み込みで元に戻る', () => {
    const csv = buildDonationsCsv([{ ...sample[0], municipality: '=SUM(A1)' }])
    expect(csv).toContain("'=SUM(A1)")
    expect(parseDonationsCsv(csv)[0].municipality).toBe('=SUM(A1)')
  })
  it('見出しが違うCSVは拒否', () => {
    expect(() => parseDonationsCsv('a,b,c\n1,2,3')).toThrow()
  })
  it('不正な行は行番号付きで拒否', () => {
    expect(() => parseDonationsCsv('日付,自治体名,寄附金額(円),ワンストップ特例\n2026-13-01,A市,5000,あり')).toThrow(/2行目/)
  })
  it('CRLF・BOMなし・全角数字の金額を許容', () => {
    const r = parseDonationsCsv('日付,自治体名,寄附金額(円),ワンストップ特例\r\n2026-01-02,A市,５，０００,なし\r\n')
    expect(r[0].amountYen).toBe(5000)
  })
  it('parseCsv は引用符内の改行を保持', () => {
    expect(parseCsv('a,"b\nc"\n')).toEqual([['a', 'b\nc']])
  })
})

describe('状態の検証', () => {
  it('JSON の往復', () => {
    const s = { ...defaultState(2026), donations: sample, salary: '5000000' }
    const back = parseStateJson(JSON.stringify(s), 2026)
    expect(back.donations).toEqual(sample)
    expect(back.salary).toBe('5000000')
  })
  it('壊れたJSON・不正な寄付記録は拒否', () => {
    expect(() => parseStateJson('{oops', 2026)).toThrow()
    expect(() => coerceState({ donations: [{ id: 'x' }] }, 2026)).toThrow()
    expect(() => coerceState(null, 2026)).toThrow()
  })
  it('BOM付きJSONも読める', () => {
    expect(parseStateJson('﻿{}', 2026).mode).toBe('estimate')
  })
})
